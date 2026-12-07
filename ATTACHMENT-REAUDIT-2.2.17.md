# Qoşma, sessiya və oxunma axınının təkrar yoxlanması — 2.2.17

7 dekabr 2026. Başlanğıc: `a0e8e60`, versiya 2.2.16. Əvvəlki düzəlişlər, bütün qoşmaların ardıcıl emalı, metadata/status yenidən yoxlamaları, ZIP CRC, BDOC digest/imza və native endirmə təsdiqi saxlanılıb. Canlı AVIS hesabında əməliyyat aparılmayıb. `[Image #1]` ayrıca görüntü kimi əlçatan deyildi; şəkil əsasında nəticə çıxarılmır.

## Arxivlərlə müstəqil tutuşdurma

| Arxiv | SHA-256 | HAR qeydi | Fayl cavabı |
| --- | --- | ---: | ---: |
| avis.zip | `728588abf54154e46b3d9fa180a7e2bb46d4171fed70c4fcc962160d7e0f3284` | 651 | 14 |
| avis-examinedoc.zip | `9ccef1fa41d0ca9991305c52b07b60555c47c1d9a94f972e8e214c18a6a8367f` | 109 | 2 |

16 HTTP 200 File Storage cavabı, 13 fərqli gövdə var: 7 BDOC, 5 PDF, 1 RAR, 1 JPEG və eyni HTML-in 2 cavabı. Hər HAR gövdəsi arxivin `site/manifest.jsonl` indeksindən tapılan raw üzvlə bayt-bayt, SHA-256 və Content-Length üzrə tutuşdurulub. Daxili ZIP CRC-ləri ayrıca Python ilə yoxlanıb. ExamineDoc 72/89 cavabları 7 583 baytlıq həqiqi HTML məktubudur; SHA-256 `b3e8ba027ae3ab54e9fa57faa4807c598a5514fa503b2550ce8b670a6bbfe9b4`.

Hər iki arxivdə saxlanmış frontend mənbələri ayrıca oxunub: `21__karg.ts:556/1065` ExamineDoc POST/status, `38__internal.ts:1010` INTERNAL POST, `44__order.ts:403/409` ORDER downloaded/complete PUT, `46__outgoing.ts:481` OUTGOING POST. `10__downlad.ts` və `225__downloader.ts` format/MIME xəritələri də nəzərdən keçirilib. Captured JavaScript icra olunmayıb.

Faktiki mutation-lar avis.zip-də 18/452 OUTGOING POST, 30 ORDER complete PUT, 56 ExamineDoc POST; ikinci arxivdə 105 ExamineDoc POST-dur. Hamısı HTTP 200 və `{comment:""}` göstərir. İkinci arxivdə sonrakı `isRead=true` cavabı yoxdur. HTTP 200 mutation son oxunmanı sübut etmir. INTERNAL üçün bu iki HAR-da uğurlu read mutation müşahidə edilməyib; onun müqaviləsi saxlanmış frontend mənbəyi və lokal modellə yoxlanır. Yeni xəta ssenariləri sintetikdir; arxivlərdə həmin qüsurların baş verdiyi iddia edilmir.

Şəxsi gövdə və metadata yalnız ignore edilmiş `.migration/reaudit-2.2.17/` daxilindədir. Texniki qeydlər: `test-results/reaudit-2.2.17-captures.json` və `reaudit-2.2.17-contracts.json`. Ayrı HTTP ardıcıllığı qeydi `reaudit-2.2.17-http-sequence.json` daxilindədir: birinci arxivdə 14 GET və 5 HEAD File Storage sorğusu, ikincidə 2 GET var; bütün 16 GET-də `X-Task-Id` mövcuddur. OUTGOING-in `isDownloaded`, digər modulların `downloaded`, ORDER-in `familiarized` sahələri faktiki cavablarda ayrıca tutuşdurulub.

## Tapılan və düzəldilən problemlər

| Təsdiqlənmiş problem | Düzəliş |
| --- | --- |
| Status/read cavabında sadə `Session expired`, XML Error, bəzi HTML login cavabları və iç-içə JSON auth xətası yalnız cari bildirişi dayandırırdı | Aşkar sessiya rəddi eyni sabit sessiya xətasına çevrilir; sonrakı fayl və bildiriş sorğuları göndərilmir. |
| HTTP 403 içində `invalid_token` adi icazə rəddi ilə qarışdırılırdı; xəta massivində əvvəlki 503 sonrakı 401-i gizlədirdi | 403 gövdəsi mövcud ölçü/vaxt hədləri ilə oxunur. Yalnız açıq auth sübutu qlobal dayandırır. Xəta siyahısında sessiya rəddi də axtarılır. Adi `Forbidden` növbəni saxlamır. |
| Bəyan edilmiş JSON sənədində `error:{status:503,message:...}` və `success:false,error:{...}` uğurla endirilə bilirdi | Yalnız xəta sahələrindən ibarət cavablar məhdud dərinliklə yoxlanır. Əlavə sənəd məlumatı olan nümunələr və adi `error`/`errors` sahələri saxlanır. |
| `<p>Bad Gateway</p>` kimi başlıqsız HTML xəta səhifəsi sənəd sayılırdı | İnert HTML-də bütün mətnə uyğun gələn məlum xəta ifadələri yoxlanır. Adi XML qeydlərinin Code/Message sahələri öz-özünə sessiya xətası sayılmır. |
| 4 KiB-dən böyük, boşluqlarla doldurulmuş xəta mətni generic binary MIME altında qəbul edilirdi | 32 MiB həddinədək bütöv mətn yoxlanır. Yalnız başlanğıc fraqmentinə görə qərar verilmir; eyni ifadənin sənəd nümunəsi olması ayrıca test olunur. |
| Düzgün ANSI RTF/Word UTF-8 tələbindən keçmirdi; yarımçıq RTF və səhv binary uzunluqları qəbul edilirdi; RTF daxilində HTML nümunəsi login sayılırdı | RTF bayt sintaksisi ayrıca yoxlanır: başlıq, qruplar, escape, hex və `\binN` sərhədləri. ANSI baytları dəyişdirilmir, sənəd mətnindəki HTML icra/təfsir edilmir. Daha güclü PDF/ZIP/BDOC və şəkil tələbləri keçilmir. |

İlk 23 yeni sınaqdan 20-si düzəlişdən əvvəl uğursuz idi (`reaudit-2.2.17-red.json`). RTF üzrə 14 yeni sınaqdan 10-u əvvəlki davranışda uğursuz idi (`reaudit-2.2.17-rtf-red.json`). HTTP 403 və xəta siyahısı üçün əlavə reproduksiyalar `reaudit-2.2.17-extra-red.json` daxilindədir; bu aralıq qeyddə düzəliş hazırlanarkən tutulan bir adi-XML regression-u da var və o da aradan qaldırılıb. Keçməyən cəhdlər uğurlu yoxlama kimi təqdim edilmir.

RTF qrup/escape/binary qaydaları [LibreOffice RTF tokenizer mənbəyi](https://github.com/LibreOffice/core/blob/master/sw/source/writerfilter/rtftok/rtftokenizer.cxx) ilə tutuşdurulub. Oxunmuş mənbənin SHA-256 cəmi `771c7ffa6862dc9f10326330728d813a9650091fb90248390c8803fc9e10d5e6`-dır. Bu yoxlama tam RTF renderer deyil.

## Emal müqaviləsi və sınaq əhatəsi

Hər bildiriş: aktual status/kimlik → bütün qoşmalar → format və bayt yoxlaması → native endirmənin son adı/ölçüsü və tamamlanması → qoşma/status yenidən yoxlaması → zəruri downloaded/action təsdiqi → read mutation → son oxunma təsdiqi → növbəti bildiriş. Xətalı qoşma və ya təsdiq varsa cari bildiriş uğurlu sayılmır; səbəb hesabatda qalır və növbəti bildiriş işlənir. Stop və sessiya itkisi qlobaldır. Qəbul edilmiş, lakin təsdiqlənməmiş read mutation təkrarlanmır.

Mövcud və yeni testlər HTML/HTM/XHTML fraqmentləri, uzun başlanğıc şərhləri, UTF-8/UTF-16 və BOM, JSON/XML/mətn/CSV, Word/Excel HTML/XML/RTF və ZIP paketləri, PDF, ADOC/BDOC, ZIP/RAR/7z və şəkilləri əhatə edir. Metadata alias-ları, MIME, Content-Disposition `filename`/`filename*`, boş/natamam/korlanmış/böyük gövdələr, ziddiyyətli formatlar, server oxunma təsdiqinin olmaması və qoşma məlumatının dəyişməsi yoxlanır.

Chromium yalnız lokal Playwright cavabları ilə işləyir. Arxivlərin 16 orijinal gövdəsi diskə endirilir; bayt, ölçü, SHA-256 və adlar müqayisə edilir. Bütün dörd task növündə çoxlu qoşma, təsdiq xətasından sonra davametmə, diskə ilk fayl yazıldıqdan sonra metadata dəyişməsi, XML sessiya rəddi, ANSI/binary RTF və yarımçıq RTF yoxlanır. Ayrıca ExamineDoc status/read cavablarında mətn və HTTP 403 auth xətaları yoxlanır. Hər mutation zamanı native endirmələrin bitməsi və növbəti bildirişdən əvvəl son read təsdiqi assertion-larla tələb olunur. Məcburi `.xls` → `.htm` ad dəyişikliyi cari bildirişin oxunmasını bloklayır; normal unikal ad əlavələri qəbul olunur.

## Yekun yoxlamalar və paketlər

`npm run verify` tam keçib: TypeScript, Biome (**70 fayl**), Vitest (**1 140 keçən test**, **34 keçən + 1 ötürülmüş test faylı**), Chrome production build və bütün native Chromium dəstləri. `AVIS_EXAMINEDOC_FIXTURE` təyin edilmədiyindən əvvəlki tək-fayllıq HTML replay testinin 1 halı ötürülüb; təqdim edilmiş arxivdəki həmin HTML-in iki cavabı yeni indekslə ayrıca keçib. Köhnə `catched/catcher-AI-f2aada23` korpusu mövcud olmadığından ona bağlı dinamik test faylı da işlənməyib. Sonradan daha sərt nəticə/mutation assertion-ları ilə yeni **44 regression testi** ayrıca yenidən keçib. Firefox MV2 production build də uğurludur.

Chromium **159.0.8154.6**: əsas smoke, **119 regression ssenarisi**, dashboard və **52 qoşma axını** keçib; brauzer xəta siyahıları boşdur. Son qoşma dəstində **138 təsdiqlənmiş disk faylı** ad, ölçü, bayt və SHA-256 üzrə yoxlanıb; bunlara arxivlərin **16 orijinal cavabı** daxildir. Bundan əlavə, brauzerin sonluğunu məcburi dəyişdirdiyi **1 disk faylının** baytları yoxlanıb: fayl diskdə olsa da həmin bildiriş oxunmur, növbəti normal bildiriş işlənir.

| Paket | Bayt | Üzv | SHA-256 |
| --- | ---: | ---: | --- |
| Chrome MV3 2.2.17 | 191041 | 12 | `f3dfe8c83fac2481eaff7a0b25d8d9427008b13b9a4d19ce1fec4e75c9187876` |
| Firefox MV2 2.2.17 | 191103 | 12 | `a98b363aa7134574ca5cfe9d14d83818cd01555d8705eff1923b6ec338fdea42` |

Hər ZIP üzvü production build ilə bayt-bayt eynidir. CRC, SHA-256, manifest versiyası və production icazələri yoxlanıb; test host icazəsi yoxdur. Arxivlərdən çıxarılan **47 sənəd/metadata/token nümunəsi** və private-key markerləri paketlərdə tapılmayıb. Əvvəlki **38 ZIP-in hash-ləri dəyişməyib**. Capture faylları paketlərə daxil deyil.

Yoxlama qeydləri `test-results/reaudit-2.2.17-verify.log`, `reaudit-2.2.17-firefox.log`, `reaudit-2.2.17-final-regressions.json`, `reaudit-2.2.17-packages.json` və versiyaya bağlı `reaudit-2.2.17-browser-*.json` fayllarıdır. Ümumi nəticə və mənbə/build hash-ləri `reaudit-2.2.17-final-summary.json` daxilindədir. Bu lokal sübut qovluğu Git-ə daxil edilmir.

## Qalan sərhədlər

- Canlı AVIS və native Firefox sınağı aparılmır. Firefox MV2 build və mövcud Promise API modeli yoxlanır; ZIP mağaza imzası daşımır.
- JSON/HTML/XML/mətn xəta tanınması konservativ struktur və məlum ifadələrə əsaslanır. Hər mümkün server mesajını sənəddən semantik ayırmaq zəmanəti yoxdur; həqiqi sənəd yalnız xəta cavabından ibarətdirsə rədd edilə bilər. JSON xəta zərfi 8 iç-içə səviyyə ilə məhduddur.
- Fayl qəbulu 250 MiB, ZIP/binary struktur yoxlaması 100 MiB, mətn/JSON/XML/HTML/RTF 32 MiB ilə məhduddur. Naməlum binary formatlar əvvəlki siyasətlə `valid:null` olaraq qala bilər; 32 MiB-dən böyük naməlum binary üçün bütöv mətn təsnifatı aparılmır. ZIP64, şifrəli/multi-disk ZIP və bəzi RAR variantları dəstəklənmir.
- RTF qrupları və binary sərhədləri yoxlanır; bütün control word semantikası, daxil edilmiş obyektlər və render yoxlanmır. Office daxili sxemləri, bütün PDF obyektləri, şəkil piksel axını və sıxılmış RAR payload-u üçün tam decoder yoxdur.
- BDOC kriptoqrafik imza və payload digest yoxlaması sertifikat etibar zənciri/ləğv statusu yoxlaması deyil.
- Production extension diskdəki faylı yenidən açıb hash-ləmir: SHA-256 HTTP gövdəsinə aiddir; brauzerdən son ad/ölçü/vəziyyət alınır. Lokal Chromium sınağı isə disk baytlarını ayrıca hash-ləyir.
- Son metadata GET-i ilə mutation serverdə atomik kilidlənmir. Stop artıq tamamlanmış disk faylını silmir və serverə çatmış mutation-u geri qaytarmır. Məxfi, boş, itkin ID-li və yoxlamadan keçməyən qoşmalı bildiriş oxunmuş qeyd edilmir.

## Təkrar icra

```powershell
python scripts/inspect-attachment-captures.py C:\Users\Acer\Downloads\avis.zip C:\Users\Acer\Downloads\avis-examinedoc.zip --output .migration/reaudit-2.2.17
$env:AVIS_ATTACHMENT_CAPTURE_INDEX = '.migration/reaudit-2.2.17/index.json'
npm run verify
npm run build:firefox
python scripts/package-release.py --capture-index .migration/reaudit-2.2.17/index.json --archive C:\Users\Acer\Downloads\avis.zip --archive C:\Users\Acer\Downloads\avis-examinedoc.zip
```

Paketlər: [Chrome MV3](releases/avis-assistant-2.2.17-chrome-mv3.zip), [Firefox MV2](releases/avis-assistant-2.2.17-firefox-mv2.zip), [SHA-256](releases/SHA256SUMS.txt).

Chrome: ZIP-i çıxarın, mövcud extension qovluğunu yeniləyib `chrome://extensions` → **Reload** edin; başqa qovluq istifadə olunursa **Load unpacked** ilə seçib köhnə nüsxəni söndürün. Versiya **2.2.17** olmalıdır; AVIS tabını yeniləyin. Mənbədən quraşdırmada `.output/chrome-mv3` istifadə olunur. Firefox: ZIP-i çıxarıb `about:debugging` → **This Firefox** → **Load Temporary Add-on** ilə `manifest.json` seçin. Müvəqqəti əlavə restart-dan sonra yenidən yüklənməlidir.
