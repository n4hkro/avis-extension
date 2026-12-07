# Qoşma və oxunma axınının müstəqil yoxlanması — 2.2.18

7 dekabr 2026 tarixində başlayan yoxlama. Başlanğıc commit: `7971b87`, versiya 2.2.17. Əvvəlki dəyişikliklər və ZIP CRC, BDOC digest/imza, metadata/kimlik, native endirmə və server statusu yoxlamaları saxlanılıb. Canlı AVIS əməliyyatı aparılmayıb.

## Şəkil və arxiv sübutları

Bu yoxlamada təqdim edilmiş şəkil oxunub: `.htm` qoşması `text/html` cavabına görə rədd edilib, panel “Emal xəta ilə dayandı” göstərir. Şəkildə versiya görünmür; bunu 2.2.17-də baş vermiş hadisə kimi təqdim etmək olmaz. Şəkildəki fayl adı `avis-examinedoc.zip` daxilindəki HTML qoşmasının metadatası ilə tam uyğun gəlir.

| Arxiv | SHA-256 | HAR qeydi | Fayl cavabı |
| --- | --- | ---: | ---: |
| avis.zip | `728588abf54154e46b3d9fa180a7e2bb46d4171fed70c4fcc962160d7e0f3284` | 651 | 14 |
| avis-examinedoc.zip | `9ccef1fa41d0ca9991305c52b07b60555c47c1d9a94f972e8e214c18a6a8367f` | 109 | 2 |

16 HTTP 200 File Storage cavabı, 13 fərqli gövdə: 7 BDOC, 5 PDF, 1 RAR, 1 JPEG, eyni HTML-in 2 cavabı. HAR gövdəsi `site/manifest.jsonl` indeksindən tapılmış orijinal arxiv üzvü ilə bayt-bayt, SHA-256 və Content-Length üzrə yenidən tutuşdurulub. Daxili ZIP CRC-ləri ayrıca Python ilə yoxlanıb. ExamineDoc 72/89 cavabları 7 583 baytdır; SHA-256: `b3e8ba027ae3ab54e9fa57faa4807c598a5514fa503b2550ce8b670a6bbfe9b4`. Şəkildəki sənəd xəta səhifəsi deyil; həqiqi HTML qoşmasıdır.

Hər iki arxivdən frontend müqavilələri təkrar oxunub: `21__karg.ts:556/1065`, `38__internal.ts:1010`, `44__order.ts:403/409`, `46__outgoing.ts:481`. Müvafiq faylların SHA-256 cəmləri iki arxivdə eynidir. Kodun istifadə etdiyi ExamineDoc POST/status, INTERNAL POST, OUTGOING POST və ORDER downloaded/complete PUT yolları həmin mənbələrlə uyğundur. Captured JavaScript icra edilməyib.

HAR-da faktiki mutation-lar birinci arxivdə 18/452 OUTGOING POST, 30 ORDER complete PUT, 56 ExamineDoc POST, ikinci arxivdə 105 ExamineDoc POST-dur. Hamısı HTTP 200 və `{comment:""}` göstərir. Yoxlanmış read/status qeydlərində sonrakı `isRead=true`/`familiarized=true` cavabı yoxdur. **HTTP 200 son oxunma təsdiqinin sübutu deyil.** Son təsdiq, uğursuz təsdiq və davametmə lokal modeldə ayrıca sınaqdan keçirilir. Bu HAR-larda INTERNAL read mutation müşahidə edilməyib; həmin müqavilənin sübutu saxlanmış frontend və lokal testlərdir.

Şəxsi sənəd/metadatalar yalnız ignore edilmiş `.migration/reaudit-2.2.18/` qovluğundadır. Texniki qeydlər `test-results/reaudit-2.2.18-captures.json`, `reaudit-2.2.18-contracts.json` və `.migration/reaudit-2.2.18/evidence.json` daxilindədir. Arxiv giriş başlıqları, cookie-lər və tokenlər replay zamanı istifadə edilmir.

## Orijinal fayl gövdələrinin inventarı

| HAR açarı | Format | Bayt | SHA-256 |
| --- | --- | ---: | --- |
| avis-5 | BDOC | 126440 | bb2b5c4716f23fd1285a78b75c9afcea0b8257d6f13c2443dc06208ce82ea971 |
| avis-8 | BDOC | 68947 | afaff8715e7fc634f43b3590294d74503a744f55a6c41d62cb7fe777839887d2 |
| avis-24 | BDOC | 68926 | 7de0ab21f2aeeacf4c83ed725d64b7455110730dd27678aeb2fea80c3c7560b2 |
| avis-36 | PDF | 547805 | 11a81d6e796101550bec90fd8b6873a0c2c9297a31924b5dc3c35541ef2e9784 |
| avis-38 | RAR | 6633039 | fef227a83b1fe8b49f132f44ddd77b8e9df4f8f5d6da13121330c8e6e867ccf0 |
| avis-61 | BDOC | 153555 | f0d7a79f6c4a0aa1605ec2b19a760bf7a5d3433366c41f2aef4bb9db67c97a3b |
| avis-63 | PDF | 303818 | a0d37b8b1e0dc29b901151b603c175a7a5bd841a7b14e9266a5ad9315aacff49 |
| avis-66 | PDF | 287962 | 9e257bb2d1e5bf107ee8cc514dff47bd957da4ad2c57a8b9220d9a9721541605 |
| avis-135 | PDF | 20909 | ed2a5b22e0b7cd0d0be7a5c0a835966b534a3bb089ae14ef7df6685b8b22ff3a |
| avis-138 | PDF | 1162733 | ef56757bae9403f36c1a6460e86bb6a08adc38656d20c0277eef7bd0eb372664 |
| avis-141 | JPEG | 196329 | 29abde9a15ba1acf060c107cb8715cbcae7c0bacfe35cceb95aa6456fc54630c |
| avis-145 | BDOC | 205956 | bd27ae6ede5e0534c243121aab5528082aa3e4d66d17031d50ec37d3ba88aec0 |
| avis-302 | BDOC | 205956 | bd27ae6ede5e0534c243121aab5528082aa3e4d66d17031d50ec37d3ba88aec0 |
| avis-443 | BDOC | 205956 | bd27ae6ede5e0534c243121aab5528082aa3e4d66d17031d50ec37d3ba88aec0 |
| avis-examinedoc-72 | HTML | 7583 | b3e8ba027ae3ab54e9fa57faa4807c598a5514fa503b2550ce8b670a6bbfe9b4 |
| avis-examinedoc-89 | HTML | 7583 | b3e8ba027ae3ab54e9fa57faa4807c598a5514fa503b2550ce8b670a6bbfe9b4 |

## Tapılan və düzəldilən problemlər

| Problem | Düzəliş və nəticə |
| --- | --- |
| `application/json` altında sadə mətn/HTML login cavabı JSON sintaksis xətasına çevrilirdi; növbəti bildiriş işlənə bilirdi. | JSON parse uğursuzluğu əvvəlcə açıq sessiya rəddini yoxlayır. Cari və sonrakı əməliyyatlar dayanır. JSON string formasındakı açıq sessiya xətası da nəzərə alınır. |
| UTF-16 login/xəta cavabı control JSON-un UTF-8 yoxlamasında itirdi; BOM-suz ASCII UTF-16 isə etibarlı UTF-8 kimi NUL-larla dekod olunurdu. | Orijinal baytlarda BOM/charset və BOM-suz UTF-16 bayt ardıcıllığı nəzərə alınaraq sessiya rəddi ayrıca tanınır. Control JSON üçün sərt UTF-8 tələbi saxlanılır; fayl baytları dəyişdirilmir. |
| HTTP 500 kimi başqa xəta statusunda açıq `invalid_token` varsa GET təkrarlana və növbə davam edə bilirdi. | Uğursuz HTTP cavabları mövcud ölçü/vaxt hədləri daxilində retry-dən əvvəl yoxlanır. Yalnız açıq auth sübutu qlobal dayandırır; adi server/icazə xətası əvvəlki retry/davametmə qaydasını saxlayır. |
| HTML-in `meta`, `style`, `script` və `title` elementləri bütün gövdəyə uyğun xəta mətnini gizlədə bilirdi. | İcra olunmayan inspeksiya ağacında təqdimat məzmunu çıxarılır və gövdə ayrıca yoxlanır. Orijinal sənəd baytları dəyişmir. `Bad Gateway` qəbul edilmir, `Session expired` bütün növbəni dayandırır. |
| JSON `errors:["invalid_token"]` və XML `<Code>ExpiredToken</Code>` nəzərə alınmırdı. | Yalnız tanınmış xəta zərfinin daxilində mətn elementləri və XML kodları yoxlanır. Adi sənəd sahələri üçün istisnalar saxlanır. |
| Həqiqi XML sənədində `title=Sign in`, `h1=Unauthorized` və ya `form/input` sahələri HTML login kimi yozula bilirdi. | XML kökü və Error/SOAP zərfi HTML təfsirindən əvvəl ayrılır. Adi XML sənədi qorunur; HTML metadata-sı və HTML kökü bu istisna ilə login yoxlamasını keçmir. |

İlk 22 yeni testdən **18-i əvvəlki kodda uğursuz idi**: `test-results/reaudit-2.2.18-red.json`. Əlavə BOM-suz UTF-16 yoxlamasında **4/4 hal uğursuz idi**: `reaudit-2.2.18-bomless-red.json`. Aralıq 32 testdən sonra bu sərhəd də düzəldilib. Yekun tam test icrasında yeni dəstin **36/36 regression testi** keçir. Sintetik qüsurların arxivlərdə baş verdiyi iddia edilmir.

## Davranış və sınaq əhatəsi

Hər bildiriş üçün ardıcıllıq: aktual status/kimlik → bütün qoşmalar → bayt/format yoxlaması → brauzerin endirmə təsdiqi → aktual qoşma/status → zəruri downloaded/action təsdiqləri → tək read mutation → son oxunma təsdiqi → növbəti bildiriş. Qismən uğurlu bildirişin uğurlu faylları saxlanır, xəta hesabatda qalır, bildiriş oxunmur və növbəti bildiriş işlənir. Qəbul edilmiş read mutation təkrarlanmır. Stop və sessiya itkisi bütün növbəni dayandırır.

| Sahə | Sınaq mənbələri və sərhədlər |
| --- | --- |
| HTML/HTM, JSON, XML, mətn/CSV | `attachment-formats`, `examinedoc-html`, `attachment-response-regressions`, yeni `attachment-envelope-regressions`; real HTML replay, fraqmentlər, uzun şərhlər, UTF-8/UTF-16/BOM, server xəta zərfləri və həqiqi sənəd nümunələri. |
| Word/Excel | HTML/XML/ANSI RTF/CFB və DOCX/XLSX paketləri; `attachment-rtf-regressions`, `attachment-deep-regressions`, format və native qoşma testləri. |
| PDF, ADOC/BDOC, ZIP | Başlıq/EOF/xref, ZIP strukturu/CRC, BDOC digest/imza; `integrity-adversarial`, capture/format dəstləri. `.pdf` metadata-sı altında real BDOC yalnız kriptoqrafik təsdiqdən sonra `.adoc` olur. |
| RAR, 7z və şəkillər | Raw RAR/JPEG replay; PNG/JPEG/GIF/TIFF/7z sintetik faylları; struktur/CRC və truncation yoxlamaları. Tam payload decoder deyil. |
| Metadata, MIME, HTTP adları | Bütün alias-lar və `filename`/`filename*`, ziddiyyətli sonluq və MIME, kodlama, Content-Length, Content-Range, boş və həddən böyük cavablar. |
| Brauzerin son adı/ölçüsü | Native download state, exists, fileSize/bytesReceived və sonluq yoxlanır. Lokal sınaqda disk baytları və SHA-256 ayrıca tutuşdurulur; unikal ad əlavəsi qəbul edilir, məcburi `.xls` → `.htm` cari bildirişin oxunmasını bloklayır. |
| Növbə və təsdiq | Dörd task növündə çoxlu qoşma, metadata dəyişikliyi, download/read təsdiqi çatışmazlığı, bloklanan endirmə və xəta sonrası davametmə. Native sınaqda hər mutation-dan əvvəl bütün endirmələr, növbəti bildirişdən əvvəl son read təsdiqi yoxlanır. |
| Qlobal dayandırma | Stop, HTTP 401, sessiya dəyişməsi, XML/JSON/mətn login cavabları; yeni native sınaqlar dörd task növündə Stop və sessiya itkisini də yoxlayır. |

## Yekun yoxlamalar

Son runtime kodunda TypeScript, Biome (**71 fayl**) və Vitest keçib: **1 177 test, 35 keçən test faylı**. Yeni regression dəsti **36 testdir**. Təqdim edilmiş arxivlərin 16 bayt replay-i və köhnə optional tək-HTML replay-i aktiv olub. Əvvəlki `catched/catcher-AI-f2aada23` korpusu olmadığına görə ona bağlı dinamik test faylı **0 testlə ötürülüb**; bu, yeni arxiv replay-lərinə aid deyil. Qeydlər: `test-results/reaudit-2.2.18-final-checks.log`, `reaudit-2.2.18-final-tests.json`.

İlkin `npm run verify` zamanı 1 173 test və əsas browser/dashboard dəstləri keçsə də, qoşma dəsti davam edən auditdə əlavə edilmiş BOM-suz UTF-16 ssenarisində dayandı: həmin browser icrası düzəlişdən əvvəl hazırlanmış build-i yükləmişdi. Bu icra tam uğur kimi göstərilmir (`reaudit-2.2.18-verify.log`, exit 1). Son dəyişiklikdən sonra 1 177 test, TypeScript/lint və hər iki production build yenidən yoxlanıb; yekun browser nəticəsi ayrıca saxlanır.

Son Chrome build-i ilə **Chromium 159.0.8154.6** əsas smoke, **119 regression ssenarisi**, dashboard və **77 qoşma axınını** keçib. Qoşma dəstində **152 təsdiqlənmiş disk faylı** ad, ölçü, bayt və SHA-256 üzrə yoxlanıb; bunlara arxivlərin **16 orijinal cavabı** daxildir. Əlavə **1 disk faylının** sonluğu brauzerdə məcburi dəyişdirilib və baytları ayrıca tutuşdurulub: fayl diskdə olsa da həmin bildiriş oxunmur, növbəti bildiriş işlənir. Dörd task növündə çoxlu qoşma, metadata dəyişməsi, read/download təsdiqi xətası, Stop/HTTP 401/sessiya itkisi və qismən uğurlu bildirişdən sonra davametmə sınaqdan keçirilib. Xəta siyahıları və gözlənilməz şəbəkə sorğuları boşdur; bütün portal cavabları lokaldır.

Son browser protokolu `test-results/reaudit-2.2.18-browser-final.log`; versiyaya bağlı nəticələr `reaudit-2.2.18-browser-smoke.json`, `reaudit-2.2.18-browser-audit.json`, `reaudit-2.2.18-browser-dashboard.json`, `reaudit-2.2.18-browser-attachments.json`. Bu ignore edilmiş lokal sübutlar və şəxsi capture qovluğu paketlərə daxil edilmir.

Chrome MV3 və Firefox MV2 **2.2.18** production build-ləri keçib. Paketlərin hər 12 üzvü müvafiq build ilə bayt-bayt eynidir; ZIP CRC, SHA-256, manifest versiyası və yalnız production icazələri təsdiqlənib. Əvvəlki **40 ZIP dəyişməyib**. Arxivlərdən alınmış **47 sənəd/metadata/token nümunəsi** və private-key markerləri build/paketlərdə tapılmayıb. Paketlər yalnız production JS/CSS/HTML/manifest fayllarını daşıyır; capture sənədləri, test fixture-ləri və test host icazəsi daxil deyil.

| Paket | Bayt | SHA-256 |
| --- | ---: | --- |
| [Chrome MV3 2.2.18](releases/avis-assistant-2.2.18-chrome-mv3.zip) | 191120 | `598a428d7d2913460b0a211db80de8159f7ed89e3a68be3161f694427d8ccad9` |
| [Firefox MV2 2.2.18](releases/avis-assistant-2.2.18-firefox-mv2.zip) | 191183 | `31e3c8f4156373f073c6c1cccdacd03eba9cf5b1ddb9e4f42c7c330fd7b5b6fa` |

Paket protokolu: `test-results/reaudit-2.2.18-packages.json`. Build qeydləri: `reaudit-2.2.18-chrome-final.log`, `reaudit-2.2.18-firefox.log`. [Ümumi SHA-256 siyahısı](releases/SHA256SUMS.txt).

Chrome yeniləməsi: ZIP-i çıxarın, mövcud extension qovluğunu yeniləyib `chrome://extensions` → **Reload** edin. Yeni qovluq seçirsinizsə **Load unpacked** istifadə edib köhnə nüsxəni söndürün. Versiya **2.2.18** olmalıdır; AVIS tabını yeniləyin. Firefox: ZIP-i çıxarıb `about:debugging` → **This Firefox** → **Load Temporary Add-on** ilə `manifest.json` seçin. Müvəqqəti əlavə restart-dan sonra yenidən yüklənməlidir.

## Təkrar icra

```powershell
python scripts/inspect-attachment-captures.py C:\Users\Acer\Downloads\avis.zip C:\Users\Acer\Downloads\avis-examinedoc.zip --output .migration/reaudit-2.2.18
$env:AVIS_ATTACHMENT_CAPTURE_INDEX = '.migration/reaudit-2.2.18/index.json'
# Skript optional tək-HTML fixture-ni də həmin raw gövdədən yaradır.
$env:AVIS_EXAMINEDOC_FIXTURE = '.migration/reaudit-2.2.18/examinedoc-fixture.json'
npm run verify
npm run build:firefox
python scripts/package-release.py --capture-index .migration/reaudit-2.2.18/index.json --archive C:\Users\Acer\Downloads\avis.zip --archive C:\Users\Acer\Downloads\avis-examinedoc.zip
```

## Qalan məhdudiyyətlər

- Canlı AVIS sınağı aparılmayıb. Arxivlər son read təsdiqini sübut etmir; server keçidləri lokal modelləşdirilir. Native Firefox sınağı yoxdur; MV2 build və mövcud Firefox API modeli yoxlanır. Firefox ZIP mağaza imzası daşımır.
- Server xəta tanınması struktur və məlum ifadələrə əsaslanır. Hər mümkün server cavabını sənəddən semantik ayırmaq zəmanəti yoxdur; yalnız xəta zərfindən ibarət həqiqi sənəd konservativ olaraq rədd edilə bilər. JSON xəta zərfi 8 iç-içə səviyyə ilə məhduddur.
- Fayl qəbulu 250 MiB, ZIP/binary struktur yoxlaması 100 MiB, strukturlaşdırılmış mətn/RTF 32 MiB-dir. Bütün formatlarda maksimal ölçülü real sənəd sınağı aparılmayıb. Naməlum binary formatlar mövcud siyasətlə `valid:null` ola bilər; bu, bütövlüyün təsdiqi deyil. ZIP64, şifrəli/multi-disk ZIP və bəzi RAR variantları dəstəklənmir.
- Office daxili sxemləri, bütün PDF obyektləri, şəkil piksel axını və sıxılmış RAR payload-u tam dekod edilmir. BDOC kriptoqrafik yoxlaması sertifikat etibar zənciri/ləğv statusu yoxlaması deyil.
- Production extension disk faylını yenidən açıb hash-ləmir: SHA-256 alınmış HTTP baytlarınındır; son ad/ölçü/vəziyyət brauzerdən gəlir. Lokal Chromium sınağı disk baytlarını ayrıca hash-ləyir.
- Son metadata GET-i ilə mutation arasında serverdə atomik kilid yoxdur. Stop tamamlanmış faylı silmir və artıq serverə çatmış mutation-u geri qaytarmır. Limitsiz seçim yalnız başlanğıcda görünən DOM sətirlərini əhatə edir.
