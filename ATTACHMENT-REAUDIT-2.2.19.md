# Qoşmaların və oxunma ardıcıllığının yoxlanması — 2.2.19

8 dekabr 2026. Başlanğıc: `3ab3824`, versiya 2.2.18. Təqdim edilmiş iki arxiv, `examinedoc.jpeg`, runtime və testlər yenidən araşdırılıb. Canlı AVIS əməliyyatı aparılmayıb. İstifadəçinin son göstərişinə əsasən bu versiyadan etibarən yalnız Chrome MV3 hazırlanır.

## Tapıntılar və düzəlişlər

| Müstəqil reproduksiya | Düzəliş |
| --- | --- |
| `application/octet-stream` və `.bin` altında mətnlə başlayan HTML xəta fraqmenti (`Proxy response: <h1>503 Service Unavailable</h1>`) sənəd kimi endirilir və bildiriş oxunurdu. `Unauthorized` başlığı da qlobal dayandırmanı işə salmırdı. | Dekod edilən, naməlum binary MIME-li məzmun da tam mətn/JSON/markup xəta yoxlamasından keçir. Tanınmış binary imzaları və RTF üçün mövcud yoxlamalar saxlanılıb. |
| JSON string (`"Bad Gateway"`, `"Session expired"`) və `errors:[["invalid_token"]]` kimi iç-içə massivlərdə açıq xəta gizlənirdi. | JSON scalar cavabında bütün mətnə uyğun xəta tanınır; yalnız xəta zərfinin daxilindəki massivlər mövcud dərinlik həddi ilə yoxlanır. Adi sənəd massivləri və izahlı nümunə sahələri qorunur. |
| HTML metadatası altında `<app-root><p>Bad Gateway</p></app-root>` və sessiya itkisi mətni qəbul edilirdi. | Metadata ilə HTML olduğu təsdiqlənən sənəddə xüsusi element daxilindəki bütöv xəta mətni də yoxlanır. Adi XML sənədinin sahələri üçün istisna saxlanılır. |
| BOM-suz UTF-16 baytları yanlış `charset=utf-8` başlığına görə səhv dekod edilirdi. Həqiqi HTML/JSON rədd edilir, açıq sessiya itkisi isə qlobal dayandırmaya çevrilmirdi. | BOM-dan sonra iki tam ASCII/NUL kod vahidinin bayt sübutu charset-dən üstün tutulur. Bu yalnız inspeksiya üçündür; endirilən baytlar dəyişdirilmir. Portal control JSON-u üçün sərt UTF-8 qaydası qalır. |

Yeni `tests/attachment-decoding-regressions.test.ts` dəstinin **30 testindən 24-ü əvvəlki runtime-da uğursuz idi**, 6 həqiqi sənəd nümunəsi keçirdi. Düzəlişdən sonra həmin 30 test və əlaqəli iki dəst birlikdə **96/96** keçdi. İlkin sübut: `test-results/reaudit-2.2.19-red.json`; hədəfli nəticə: `reaudit-2.2.19-focused.json`. Bu sintetik qüsurların arxivlərdə baş verdiyi iddia edilmir.

## Faktiki arxiv sübutları

| Arxiv | SHA-256 | HAR qeydi | File Storage cavabı |
| --- | --- | ---: | ---: |
| avis.zip | `728588abf54154e46b3d9fa180a7e2bb46d4171fed70c4fcc962160d7e0f3284` | 651 | 14 |
| avis-examinedoc.zip | `9ccef1fa41d0ca9991305c52b07b60555c47c1d9a94f972e8e214c18a6a8367f` | 109 | 2 |

16 HTTP 200 cavabı 13 fərqli gövdədir: 7 BDOC, 5 PDF, 1 RAR, 1 JPEG və eyni HTML-in 2 cavabı. HAR gövdələri `site/manifest.jsonl` vasitəsilə tapılmış arxiv üzvlərindən birbaşa oxunan raw baytlarla, SHA-256 və Content-Length ilə tutuşdurulub. ZIP konteynerlərinin daxili CRC-ləri Python ilə ayrıca yoxlanıb. Şəxsi sənədlər `.migration/reaudit-2.2.19/` daxilindədir; token/cookie/sorğu başlıqları replay-ə daşınmır.

Şəkildəki `.htm` faylının adı ikinci arxivin metadatasına uyğundur. Hər iki raw HTML cavabı **7 583 baytdır**, SHA-256 `b3e8ba027ae3ab54e9fa57faa4807c598a5514fa503b2550ce8b670a6bbfe9b4`. Bu həqiqi HTML sənədidir; şəkil extension versiyasını göstərmir. Şəkildəki hadisənin 2.2.18-də baş verdiyi nəticəsi çıxarılmır.

Təqdim edilmiş ekran görüntüsü `examinedoc.jpeg` ayrıca yoxlanıb: **127 040 bayt**, SHA-256 `5cd8ac4537858bccdc11c4a447287440468c28c86ccd6c1fe97e59d4b843ab73`. Görüntü yalnız paneldəki xətanı göstərir; onun piksel məzmunu arxivdəki HTTP gövdəsinin sübutu kimi istifadə edilməyib.

Metadata `contentType` bu 16 cavabın uyğun qoşma qeydlərində yoxdur. Formatı yalnız HTTP MIME ilə müəyyən etmək olmaz: RAR `application/x-compressed`, BDOC-lar `application/octet-stream` altında gəlir. Bir BDOC-un metadata/HTTP adı `.pdf`-dir; yalnız mövcud imza/digest yoxlaması keçdikdən sonra `.adoc` kimi saxlanır. HTML üçün müstəqil metadata adı tələb olunur; HTTP `Content-Disposition` təkbaşına sənəd istisnası vermir.

Saxlanmış frontend müqavilələri hər iki arxivdən ayrıca oxunub, kod icra edilməyib: `21__karg.ts:556/1065` (ExamineDoc POST/status), `38__internal.ts:1010` (INTERNAL POST), `44__order.ts:403/409` (ORDER downloaded/complete PUT), `46__outgoing.ts:481` (OUTGOING POST). Dörd mənbənin SHA-256 cəmləri iki arxivdə eynidir. Runtime metodları və DTO gövdələri bu müqavilələrlə uyğundur.

HAR-dakı faktiki mutation-lar birinci arxivdə 18/452 (OUTGOING), 30 (ORDER), 56 (ExamineDoc), ikinci arxivdə 105 (ExamineDoc) qeydləridir; HTTP 200 və `{comment:""}` müşahidə olunur. Oxunan status qeydlərinin heç biri sonrakı `isRead=true`/`familiarized=true` keçidini göstərmir. **Son oxunma təsdiqi HAR ilə sübut olunmur**; uğurlu/uğursuz keçidlər lokal modeldə yoxlanır. INTERNAL mutation-un faktiki sorğusu bu HAR-larda yoxdur; müqavilə sübutu saxlanmış frontend-dir.

Arxiv və müqavilə qeydləri: `test-results/reaudit-2.2.19-captures.json`, `test-results/reaudit-2.2.19-contracts.json`.

## Qorunan davranış və əhatə

Hər bildiriş üçün aktual kimlik/status → bütün qoşmaların alınması və format/bayt yoxlaması → brauzerin faktiki completion/ad/ölçü təsdiqi → aktual metadata və zəruri server downloaded/actions yoxlamaları → tək read mutation → server oxunma təsdiqi → növbəti bildiriş ardıcıllığı saxlanılıb. Fayl və ya təsdiq xətası hesabatda qalır; natamam bildiriş oxunmuş sayılmır və növbə davam edir. Stop, giriş itkisi və sessiya dəyişikliyi bütün növbəni dayandırır.

| Sahə | Yoxlamalar |
| --- | --- |
| HTML/HTM, JSON, XML, mətn/CSV | Həqiqi raw HTML, sənəd/xəta ayrımı, UTF-8/UTF-16/BOM, uzun başlanğıc şərhləri, HTML fraqmentləri, yeni yanlış charset və xəta zərfi halları. |
| Word/Excel | CFB, ANSI RTF, Office HTML/XML və DOCX/XLSX ZIP hissələri; kodlama və natamam struktur halları. |
| PDF, ADOC/BDOC, ZIP | PDF başlıq/EOF/xref, ZIP struktur/CRC, BDOC digest və kriptoqrafik imza yoxlamaları. |
| RAR, 7z, şəkillər | Raw RAR/JPEG, sintetik PNG/JPEG/GIF/TIFF/7z, imza/struktur və natamam gövdələr. |
| Metadata və HTTP | Ad/sonluq/MIME alias-ları, Content-Disposition, Content-Length/Range, boş/böyük/korlanmış fayllar və format ziddiyyətləri. |
| Native endirmə | Brauzerin ad dəyişməsi və unikallaşdırması, diskdəki bayt/SHA-256, bloklanmış endirmə, metadata dəyişikliyi və read/download təsdiqinin yoxluğu. |
| Dörd task növü | Çoxlu qoşma, qismən uğurdan sonra davametmə, son təsdiqdən əvvəl növbəti bildirişin başlamaması, Stop/HTTP 401/sessiya itkisi. |

## Chrome buraxılış qaydası

`build:firefox` npm skripti və Firefox manifest parametrləri silinib. WXT `config:resolved` mərhələsində yalnız Chrome/MV3 qəbul edir; Firefox daxil olmaqla başqa hədəf build başlamadan rədd edilir. Paketləmə skripti yalnız `.output/chrome-mv3` oxuyur. Cari README-lər, release təlimatı, arxitektura və `AGENTS.md` bu qaydanı saxlayır. Köhnə paketlər/auditlər tarixi sübut olaraq qalır. Bu auditdə Firefox build-i və paketi hazırlanmayıb.

## Yekun yoxlamalar və paket

- TypeScript (`npm run typecheck`) və Biome (**72 fayl**) keçib.
- Vitest: **1 207 test / 36 testli fayl**, hamısı keçib. Yeni regression dəsti **30/30**-dur. Arxivlərin 16 raw replay-i və həmin HTML-in əvvəlki optional replay-i aktiv olub. Mövcud olmayan köhnə `catched/catcher-AI-f2aada23` korpusuna bağlı əlavə `capture-local.test.ts` faylı 0 testlə qalıb; bu, təqdim edilmiş iki arxivə aid deyil.
- Chrome MV3 **2.2.19** production build-i keçib. `verify` zəncirinin bütün mərhələləri eyni final runtime-da ayrıca icra edilib: typecheck/lint → test → build → test:browser. Son üç mərhələ vahid prosesdə exit 0 ilə tamamlanıb; səhvdən sonra davam edən build yoxdur.
- **Chromium 159.0.8154.6**: smoke, **119 regression**, dashboard və **93 qoşma axını** keçib. **166 disk faylı**, o cümlədən arxivlərdən **16 orijinal cavab**, ad/ölçü/bayt/SHA-256 ilə yoxlanıb. Əlavə **1 faylın** sonluğu `.xls` → `.htm` məcburi dəyişdirilib: disk baytları eyni olsa da cari bildiriş oxunmayıb və növbəti bildiriş tamamlanıb. Yeni native ssenarilər yanlış charset altında UTF-16 baytlarını, scalar/nested JSON və xüsusi HTML elementlərini də əhatə edir.
- Dörd task növündə Stop, HTTP 401 və sessiya itkisi, çoxlu qoşma, qismən uğur, metadata dəyişikliyi və server təsdiqinin alınmaması sınaqdan keçib. Hər mutation-dan əvvəl native endirmələr, növbəti bildirişdən əvvəl read təsdiqi yoxlanıb. Browser/dashboard xəta siyahıları və gözlənilməz sorğular boşdur; bütün AVIS cavabları lokaldır.
- Chrome ZIP-inin **12 üzvü** build ilə bayt-bayt eynidir; ZIP CRC, SHA-256, manifest versiyası və production icazələri yoxlanıb. **42 əvvəlki paket dəyişməyib**. Arxivlərdən alınmış **47 şəxsi sənəd/metadata/token nümunəsi** və private-key markerləri build/paketdə tapılmayıb. Paket yalnız production JS/CSS/HTML/manifest daşıyır; capture, fixture, credential və test host icazəsi yoxdur.
- Firefox build-i/paketi yaradılmayıb. WXT konfiqurasiya qoruyucusunun yoxlamasında Chrome MV3 qəbul edilib, Firefox MV2/MV3 və digər hədəflər rədd edilib; bu yoxlama build başlatmır.

Yekun sübutlar: `test-results/reaudit-2.2.19-tests.json`, `reaudit-2.2.19-chrome.log`, `reaudit-2.2.19-browser.log`, versiyalı `reaudit-2.2.19-browser-{smoke,audit,dashboard,attachments}.json`, `reaudit-2.2.19-packages.json`, `reaudit-2.2.19-summary.json`. Bunlar lokal ignore edilmiş sübutlardır və paketə daxil edilmir.

| Paket | Bayt | SHA-256 |
| --- | ---: | --- |
| [Chrome MV3 2.2.19](releases/avis-assistant-2.2.19-chrome-mv3.zip) | 191166 | `b57f01cdede2954b00a1951d7a87f42a517b98a92f228bf48221651c59ec1807` |

[Ümumi SHA-256 siyahısı](releases/SHA256SUMS.txt).

Yeniləmə: ZIP-i çıxarın; mövcud extension qovluğunu yeni fayllarla yeniləyib `chrome://extensions` → **Reload** edin. Yeni qovluq seçirsinizsə **Load unpacked** istifadə edin və köhnə nüsxəni söndürün. Kartda **2.2.19** göründüyünü yoxlayın və AVIS tabını yeniləyin.

## Qalan məhdudiyyətlər

- Canlı AVIS işlədilməyib. Lokal status keçidləri serverin real gələcək davranışının zəmanəti deyil.
- Xəta tanınması məlum mətnlər və strukturlara əsaslanır. Yalnız xəta cavabının özündən ibarət həqiqi sənəd konservativ rədd edilə bilər; bütün mümkün server zərfləri üçün semantik zəmanət yoxdur. İç-içə xəta zərfləri 8 səviyyə ilə məhduddur.
- Fayl limiti 250 MiB, ZIP/binary struktur yoxlaması 100 MiB, strukturlaşdırılmış mətn/RTF 32 MiB-dir. Bütün formatlarda maksimal ölçülü real sənəd yoxlanmayıb. Naməlum binary `valid:null` ola bilər; bu bütövlük təsdiqi deyil. ZIP64, şifrəli/multi-disk ZIP və bəzi RAR variantları dəstəklənmir.
- Office sxemləri, bütün PDF obyektləri, şəkil piksel axını və RAR payload-u tam dekod edilmir. BDOC imzasının yoxlanması sertifikat trust chain/revocation yoxlaması deyil.
- BOM-suz UTF-16 aşkarlanması başlanğıcdakı ASCII/NUL cütlərinə əsaslanır; istənilən yanlış charset üçün universal dekoder deyil. Baytlar düzəldilmir və çevrilmir.
- Production extension disk faylını yenidən açıb hash-ləmir. HTTP gövdəsi hash-lənir, son ad/ölçü/vəziyyət brauzerdən təsdiqlənir. Lokal Chromium sınağı disk baytlarını ayrıca yoxlayır.
- Son metadata GET-i ilə mutation arasında serverdə atomik kilid yoxdur. Stop tamamlanmış faylı silmir və serverə çatmış mutation-u geri qaytarmır. Limitsiz seçim başlanğıcda görünən DOM sətirlərini əhatə edir.

## Təkrar icra

```powershell
python scripts/inspect-attachment-captures.py C:\Users\Acer\Downloads\avis.zip C:\Users\Acer\Downloads\avis-examinedoc.zip --output .migration/reaudit-2.2.19
$env:AVIS_ATTACHMENT_CAPTURE_INDEX = '.migration/reaudit-2.2.19/index.json'
$env:AVIS_EXAMINEDOC_FIXTURE = '.migration/reaudit-2.2.19/examinedoc-fixture.json'
npm run verify
python scripts/package-release.py --capture-index .migration/reaudit-2.2.19/index.json --archive C:\Users\Acer\Downloads\avis.zip --archive C:\Users\Acer\Downloads\avis-examinedoc.zip
```

## Orijinal fayl gövdələrinin inventarı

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
