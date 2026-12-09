# Qoşmaların müstəqil təkrar auditi — 2.2.21

9 dekabr 2026. Başlanğıc commit `8148194`; iş qovluğunda əvvəlki sessiyanın commit edilməmiş 2.2.20 düzəlişləri, testləri, sənədləri və paketi var idi. Onlar qorunub, yenidən yoxlanıb və aşağıdakı düzəlişlər əlavə edilib. Yalnız Chrome MV3 buraxılır. Canlı AVIS əməliyyatı aparılmayıb.

## Tapıntılar və düzəlişlər

| Reproduksiya | Başlanğıcdakı davranış | Düzəliş |
| --- | --- | --- |
| `{"errors":"Bad Gateway"}` / `{"errors":"invalid_token"}` | Mətn tipli `errors` sahəsi massiv/obyekt variantları kimi yoxlanmırdı. Xəta `.json` sənədi kimi endirilə və bildiriş oxuna bilirdi. Status/read cavabında açıq giriş itkisi növbəni dayandırmırdı. | Tanınan xəta zərfində scalar `errors` da yoxlanır. Adi xəta həmin bildirişə yazılır; açıq giriş itkisi bütün emalı dayandırır. Əlavə izahlı sənəd sahələri əvvəlki kimi sənəd məlumatıdır. |
| XHTML `x:title`, `x:form`, `x:input`, `x:p` | HTML parser prefiksi element adının hissəsi sayırdı; xəta başlığı, password forması və bloklar arasında bölünmüş xəta mətni yoxlamadan yayına bilirdi. | Düzgün XHTML ağacı namespace və lokal element adları ilə yoxlanır. Tam səhifə və fraqmentlər inert template-də araşdırılır; script/şəkil resursları işə salınmır, saxlanan baytlar dəyişmir. |
| `.xml` adı və HTML MIME altında prefiksli XHTML / şərhdə saxta `xmlns` mətni | Etibarlı prefiksli XHTML rədd edilirdi, şərhdəki namespace mətni format uyğunluğu sübutu sayıla bilirdi. | XML sintaksisindən sonra kök elementin həqiqi `namespaceURI` dəyəri yoxlanır. Prefiksli XHTML qəbul olunur, saxta namespace rədd edilir. |

İlkin regression dəstində **25 testdən 20-si uğursuz, 5-i uğurlu** idi: `test-results/reaudit-2.2.21-red.json`. Bu reproduksiyalar sintetikdir; arxivlərdə həmin xətaların baş verdiyi iddia edilmir. Son dəst ayrıca XHTML fraqmentləri, UTF-16BE/BOM və uzun şərh, yad XML namespace-ləri və HTTP MIME uyğunluğunu da əhatə edir.

Əvvəlki [2.2.20 düzəlişləri](ATTACHMENT-REAUDIT-2.2.20.md) saxlanıb: `error_description/error_uri`, whitespace və HTML blok sərhədlərində xəta tanınması, Word HTML və gec namespace-li Office sənədləri. CRC, ZIP/BDOC digest və kriptoqrafik imza, HTTP uzunluq, metadata, native endirmə və server təsdiqləri zəiflədilməyib.

## Arxivlərdəki faktlar

| Giriş | Ölçü / qeydlər | SHA-256 |
| --- | --- | --- |
| `avis.zip` | 646 191 101 bayt; 651 HAR qeydi; 14 fayl cavabı | `728588abf54154e46b3d9fa180a7e2bb46d4171fed70c4fcc962160d7e0f3284` |
| `avis-examinedoc.zip` | 264 090 509 bayt; 109 HAR qeydi; 2 fayl cavabı | `9ccef1fa41d0ca9991305c52b07b60555c47c1d9a94f972e8e214c18a6a8367f` |
| `examinedoc.jpeg` | 127 040 bayt | `5cd8ac4537858bccdc11c4a447287440468c28c86ccd6c1fe97e59d4b843ab73` |

Arxivlər bu sessiyada yenidən açılıb. **16 HTTP cavabı, 13 fərqli gövdə**: 7 BDOC, 5 PDF, 1 RAR, 1 JPEG və eyni HTML-in 2 cavabı. HAR gövdələri manifest SHA-256 cəmləri ilə tapılmış raw arxiv üzvlərindən oxunan baytlarla birbaşa tutuşdurulub. HTTP Content-Length və daxili ZIP CRC-ləri yoxlanıb. Raw sənədlər yalnız ignore edilmiş `.migration/reaudit-captures/` daxilindədir; replay captured script, cookie və giriş tokenlərindən istifadə etmir.

Şəkildə `.htm` qoşmasının `text/html` səbəbindən rədd edilməsi görünür. Arxivdə həmin HTML-in hər iki cavabı **7 583 bayt**, SHA-256 **`b3e8ba027ae3ab54e9fa57faa4807c598a5514fa503b2550ce8b670a6bbfe9b4`**-dür. Metadata/HTTP `.pdf` adlı bir qoşma faktiki imzalı BDOC-dur; yalnız mövcud imza yoxlamasından sonra `.adoc` saxlanır. Metadata, HTTP başlıqları və baytlar təkbaşına bir-birinin əvəzi sayılmır. Orijinal faylların tam SHA-256 inventarı [2.2.20 hesabatındadır](ATTACHMENT-REAUDIT-2.2.20.md#orijinal-fayl-inventarı); bu sessiyada eyni cəmlər yenidən alınıb.

Hər arxivdən `21__karg.ts`, `38__internal.ts`, `44__order.ts`, `46__outgoing.ts` yenidən oxunub. Dörd mənbənin SHA-256 cəmləri arxivlər arasında eynidir. Runtime-dakı beş read/download mutation-un route, HTTP metod və DTO müqavilələri mənbələrlə uyğundur. HAR-da 5 read mutation HTTP 200 və `{comment:""}` ilə görünür. INTERNAL mutation və ORDER downloaded mutation üçün bu HAR-larda faktiki sorğu yoxdur; müqavilə sübutu captured frontend mənbəyidir.

**HAR son `isRead=true` / `familiarized=true` keçidini göstərmir.** Qəbul edilmiş mutation son oxunmanın sübutu sayılmır; uğurlu/uğursuz yekun təsdiqlər lokal modellərdə yoxlanır. Faktiki sorğu/cavab sübutu ilə modelləşdirilmiş son statuslar bu hesabatda ayrılır.

## Davranış və yoxlama əhatəsi

`AdminDocReview`, `ExamineDoc`, `IntDocExamine`, `OutDocExamine`: aktual kimlik/status → bütün qoşmaların bayt/format yoxlaması → native completion, son ad və ölçü → aktual metadata və server downloaded/action təsdiqləri → tək read mutation → server oxunma təsdiqi → növbəti bildiriş.

Fayl/format/endirmə və ya təsdiq xətası hesabatda qalır. Natamam bildiriş oxunmur, onun sonrakı sağlam qoşmaları mümkün olduqda saxlanır və növbəti bildiriş işlənir. Stop, HTTP 401, açıq giriş itkisi və sessiya dəyişikliyi bütün növbəni dayandırır. Metadata dəyişikliyi həmin bildirişin sonrakı endirmə/oxunmasını dayandırır. Testlər bütün bunları, adın unikallaşdırılmasını və sonluğun məcburi dəyişdirilməsini yoxlayır.

Format dəstləri HTML/HTM/XHTML, JSON, XML, mətn/CSV, Word/Excel CFB/RTF/HTML/XML/OOXML, PDF, ADOC/BDOC, ZIP, RAR, 7z və PNG/JPEG/GIF/TIFF-i əhatə edir. Boş/natamam/korlanmış və limitdən böyük cavablar, UTF-8/UTF-16/BOM, yanlış charset, uzun şərhlər və HTML fraqmentləri ayrıca sınaqdadır.

## Yekun yoxlamalar və paket

- `npm run verify`: exit 0 — TypeScript, Biome, **1 268 test** (38 keçən fayl, 1 optional skipped), Chrome MV3 build və Chromium smoke/audit/dashboard/attachment ssenariləri.
- Chromium **159.0.8154.6** native endirməsi: **125 ssenari**, **214 disk faylı** (16 arxiv replay faylı daxil), ölçü/ad/SHA-256 yoxlaması; filename suffix dəyişdirilməsi natamam bildiriş kimi rədd edilib.
- Yeni browser ssenariləri dörd task tipində scalar `errors`, prefiksli XHTML xəta/giriş cavabları, sonrakı qoşmanın saxlanması, mutation-dan əvvəl completion və xarici resursun icra edilməməsini yoxladı. Bütün AVIS cavabları lokal modelləşdirilib; gözlənilməz şəbəkə sorğusu yoxdur.
- Chrome ZIP build ilə üzvlər üzrə eynidir; əvvəlki 44 paket dəyişməyib. Şəxsi capture/sənəd/token paketə daxil edilməyib. Firefox build/paketi hazırlanmayıb.

Paket: **191 453 bayt**; SHA-256: `be57859d651e606caeca4e787cc1bc9589488795441288407433052fd5aa6d2d`.

## Qalan məhdudiyyətlər

- Canlı AVIS istifadə edilməyib; gələcək server davranışı və son oxunma keçidi capture-lərdən sübut olunmur.
- Xəta ayrımı məlum mətn və strukturlara əsaslanır. Tamamilə naməlum zərf tanınmaya bilər; yalnız xəta mesajından ibarət həqiqi sənəd konservativ rədd edilə bilər. JSON xəta zərfi dərinliyi 8-dir.
- Fayl limiti 250 MiB, ZIP/binary struktur limiti 100 MiB, strukturlaşdırılmış mətn/RTF limiti 32 MiB-dir. Hər formatın maksimal ölçülü real faylı sınaqdan keçirilməyib. Naməlum binary fayllar `valid:null` ilə saxlanıla bilər; bu tam bütövlük təsdiqi deyil.
- PDF-in bütün obyektləri, Office sxemləri, şəkillərin piksel axını və RAR payload-u tam dekod edilmir. ZIP64, şifrəli/multi-disk ZIP və bəzi RAR variantları dəstəklənmir. BDOC yoxlaması sertifikat trust chain/revocation yoxlaması deyil.
- Production extension HTTP gövdəsini hash-ləyir və browser completion/ad/ölçüsünü yoxlayır; disk faylını yenidən açıb hash-ləmir. Lokal Chromium testi disk baytlarını ayrıca müqayisə edir.
- Son metadata GET-i ilə mutation arasında atomik server kilidi yoxdur. Stop artıq saxlanmış faylı silmir və serverə çatmış əməliyyatı geri qaytarmır. Məxfi qoşmalar avtomatik endirilmir və belə bildiriş tam endirilmiş sayılmır. Limitsiz seçim başlanğıcda görünən DOM sətirlərinə aiddir.

## Təkrar icra

```powershell
python scripts/inspect-attachment-captures.py C:\Users\Acer\Downloads\avis.zip C:\Users\Acer\Downloads\avis-examinedoc.zip
$env:AVIS_ATTACHMENT_CAPTURE_INDEX = '.migration/reaudit-captures/index.json'
$env:AVIS_EXAMINEDOC_FIXTURE = '.migration/reaudit-captures/examinedoc-fixture.json'
npm run verify
python scripts/package-release.py --capture-index .migration/reaudit-captures/index.json --archive C:\Users\Acer\Downloads\avis.zip --archive C:\Users\Acer\Downloads\avis-examinedoc.zip
```
