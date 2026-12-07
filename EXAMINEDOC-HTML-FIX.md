# ExamineDoc HTML qoşması və bildirişlərin ayrıca emalı — 2.2.13

Bu sənəd əvvəlki buraxılışın qeydidir. Cari davranış və əlavə düzəlişlər: [2.2.15 müstəqil təkrar yoxlama](ATTACHMENT-REAUDIT-2.2.15.md).

7 dekabr 2026 tarixli şəkil və `avis2-examinedoc.zip` arxivi üzrə düzəliş.

## Səbəb

Şəkildəki `Fayl əvəzinə JSON/HTML cavabı alındı: text/html` xətası həqiqi `.htm` məktubuna tətbiq edilirdi. Arxivdə qoşma siyahısı `.htm` adı, `main: true`, `confidential: false` qaytarır. File Storage cavabı HTTP 200, `Content-Type: text/html`, uyğun `Content-Disposition: attachment` adı və 7 583 bayt uzunluq daşıyır. Gövdə “Məktub” başlıqlı XHTML sənədidir.

Mənbə: `network.har` daxilində sıfırdan başlayan 87/90 nömrəli qoşma cavabları və 72/89 nömrəli fayl cavabları. Faylın SHA-256 cəmi `b3e8ba027ae3ab54e9fa57faa4807c598a5514fa503b2550ce8b670a6bbfe9b4`-dür. Şəxsi sənəd və giriş məlumatları repozitoriyaya və hazır paketlərə köçürülmür.

`src/entrypoints/console.ts` əvvəlcə HTML HTTP tipini, daha sonra isə HTML ilə başlayan bütün gövdələri qeyd-şərtsiz rədd edirdi. Yalnız bir yoxlamanı dəyişmək problemi həll etmirdi.

## Düzəliş

- HTML istisnası aktual qoşma metadatasının `name`/`fileName` sahəsində `.htm`, `.html`, `.xhtml` genişlənməsi və ya `contentType` sahəsində `text/html`, `application/xhtml+xml` olduqda tətbiq edilir. Yalnız File Storage MIME/Content-Disposition başlığı bu istisnanı yarada bilməz.
- Gövdənin HTML başlanğıcı tələb olunur. Bütün metadata alias-ları, Content-Disposition adları və HTTP MIME üzrə PDF/ZIP/BDOC ziddiyyətləri rədd edilir. JSON xəta cavabları üçün yoxlamalar saxlanılır.
- HTML baytları render və script icrası olmadan endirilir. Hesabat `type: HTML, valid: null` göstərir; tam HTML validasiyası, autentiklik və HTML daxilindəki hər mümkün xəta səhifəsinin məzmun üzrə tanınması iddia edilmir.
- Endirmə tamamlanması, qoşma siyahısının təkrar yoxlanması, `downloaded=true`, aktual action icazəsi və `isRead=true` təsdiqi əvvəlki qaydada tələb olunur. Ortaq fayl yolu bütün dörd dəstəklənən tapşırıq növündə işləyir.

## Yoxlama

Hər bildiriş üçün ardıcıllıq belədir: bütün qoşmalar → brauzer və server endirmə təsdiqi → oxunma əməliyyatı və təsdiqi → növbəti bildiriş. İlkin yoxlama, qoşma, icazə və təsdiq xətaları həmin bildirişin nəticəsində saxlanır; növbə davam edir. Tam endirilməmiş bildiriş oxunmuş kimi qeyd edilmir. Artıq göndərilmiş oxunma əməliyyatının təsdiqi alınmasa ayrıca `SERVER_READ_UNCONFIRMED` saxlanır və mutation təkrarlanmır.

Sessiyanın dəyişməsi, girişin itməsi, HTTP 401 və istifadəçinin Stop əmri bütün növbəni dayandırır. Başqa xətalarla tamamlanmış növbə `outcome: error`, `completedWithErrors: true`, `haltedOnTask: null` qaytarır. Panel uğurlu oxunmaların sayını və xəta səbəblərini göstərir.

`tests/task-queue-continuation.test.ts` ilkin status xətası, qoşma dəyişikliyi, məşğul task, fayl xətası, oxunma icazəsi və təsdiqi üzrə növbəti bildirişlərin işlənməsini yoxlayır. Sessiya/Stop sərhədləri ayrıca yoxlanır. Köhnə task üzrə bütövlük testləri bir bildirişlə işləyir; artıq tətbiq edilməyən “sonrakı bildirişə keçilməsin” gözləntiləri çıxarılıb. Native smoke testdə ilk bildirişin faylı HTTP 404 qaytarır, ikinci bildiriş endirilir və oxunur.

`tests/examinedoc-html.test.ts` sintetik XHTML məktubu, metadata adı/MIME variantları, qarışıq PDF/HTML qoşmaları, ziddiyyətli formatlar, gözlənilməz HTML, JSON cavabları və yarımçıq endirməni yoxlayır. Düzəlişdən əvvəl yeni dəstdə 12 ssenari uğursuz idi. Düzəlişdən sonra hədəf üzrə üç test faylında 127 ssenari, o cümlədən real sənədin lokal replay-i keçdi.

Lokal replay üçün `AVIS_EXAMINEDOC_FIXTURE` yalnız qoşma metadatası, fayl baytları, seçilmiş cavab başlıqları və SHA-256 olan lokal JSON-a yönəldilir. Giriş tokenləri oxunmur. Captured sənədin hash-i yoxlanır; sonrakı server status keçidləri test modelidir.

`scripts/browser-smoke.ts` build edilmiş extension ilə HTML-i Chromium-un real downloads API-si vasitəsilə endirir, diskdəki baytları müqayisə edir və ExamineDoc oxunma axınını yoxlayır. Sənədin test script-i və xarici şəkli icra/yüklənməməlidir. AVIS şəbəkə cavabları lokal modeldir; canlı hesabda əməliyyat aparılmır.

Yekun `npm run verify` keçib: TypeScript, Biome, **885 test / 29 test faylı**, əsas Chromium sınağı, **119 əlavə brauzer ssenarisi** və dashboard yoxlamaları uğurludur. Köhnə capture paketinə bağlı bir əlavə test faylı həmin paket mövcud olmadığı üçün ötürülüb; bu tapşırıqda verilmiş HTML sənədinin lokal replay-i isə icra edilib. Firefox build-i də keçib; native Firefox sınağı aparılmayıb.

Chrome MV3 və Firefox MV2 ZIP-lərinin hər birindəki 12 fayl production build ilə bayt-bayt tutuşdurulub. Əvvəlki 30 paket dəyişməyib. SHA-256 cəmləri [releases/SHA256SUMS.txt](releases/SHA256SUMS.txt) faylındadır. Lokal yoxlama qeydləri `test-results/examinedoc-2.2.13-verify.log`, `examinedoc-2.2.13-firefox.log` və `examinedoc-2.2.13-release-validation.json` daxilindədir.

## Yeniləmə

[Chrome paketi](releases/avis-assistant-2.2.13-chrome-mv3.zip) və [Firefox paketi](releases/avis-assistant-2.2.13-firefox-mv2.zip). Chrome-da yeni faylları mövcud extension qovluğuna çıxarın, `chrome://extensions` səhifəsində **Reload** edin və AVIS tabını yeniləyin. `.output/chrome-mv3` qovluğu istifadə edilirsə, yenilənmiş build həmin yerdədir. Kartda **2.2.13** görünməlidir.
