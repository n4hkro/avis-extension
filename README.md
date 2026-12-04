# AVIS/KARG Attachment Assistant 2.1.1

AVIS tapşırıqlar səhifəsində görünən qoşmaları yoxlayan, brauzerdə endirilməsini təsdiqləyən və dəstəklənən növlər üçün serverdə oxunma statusunu idarə edən TypeScript extension.

3 dekabr 2026 auditindəki 29 tapıntının düzəliş xəritəsi və yoxlama sərhədləri [AUDIT-FIXES.md](AUDIT-FIXES.md) daxilindədir. İlkin audit [REPO-AUDIT.md](REPO-AUDIT.md) faylında tarixi qeyd kimi saxlanılır.

4 dekabr 2026 tarixli 2.1.1 düzəlişləri sonrakı 25 tapıntını əhatə edir. Hər maddənin kod/test xəritəsi [AUDIT-FIXES-CURRENT.md](AUDIT-FIXES-CURRENT.md), ilkin müşahidələr [REPO-AUDIT-CURRENT.md](REPO-AUDIT-CURRENT.md) daxilindədir.

Davam edən auditin üç mərhələsi və kəsilmədən sonrakı yekun düzəlişlər [DEEP-AUDIT-2026-12-04.md](DEEP-AUDIT-2026-12-04.md) daxilindədir.

## Quraşdırma

Hazır Chrome və Firefox paketləri [releases/](releases/README.md) daxilindədir. Chrome ZIP-ini çıxarıb aşağıdakı **Load unpacked** addımında həmin qovluğu seçin.

Mənbədən build üçün Node.js `^22.22.2 || ^24.15.0 || >=26.0.0` tələb olunur. Lockfile asılılıqların dəqiq versiyalarını saxlayır.

```powershell
npm ci
npm run build
```

1. Chrome-da `chrome://extensions` → **Developer mode** aktiv edin.
2. **Load unpacked** ilə `.output/chrome-mv3` qovluğunu seçin.
3. `https://avis2.taxes.gov.az/member/tasks` səhifəsində sessiyanı aktiv edin.
4. Extension ikonuna basıb task növlərini, maksimum sayı və sabit fasiləni seçin.
5. **Emalı başlat** düyməsinə basın. İstəyə görə **İdarə panelini aç** ilə ayrıca dashboard-a keçin.

Yeniləmədən sonra extension-u reload edin və AVIS səhifəsini yeniləyin. Yeni `downloads` icazəsi endirmənin brauzer tərəfindən tamamlandığını yoxlamaq üçün tələb olunur. Production build-də host icazələri yoxdur; səhifəyə giriş `activeTab` ilə verilir.

Firefox üçün `npm run build:firefox` işlədin. Çıxış `.output/firefox-mv2` daxilindədir; background MV2 `browserAction` API-sini dəstəkləyir. Firefox runtime uyğunluğu unit API modeli ilə yoxlanılır; ayrıca Firefox brauzer sınağı suite-ə daxil deyil.

## Emal qaydaları

- Task növləri: `AdminDocReview`, `ExamineDoc`, `IntDocExamine`, `OutDocExamine`. Naməlum növlərə API sorğusu göndərilmir.
- Task növü filtri maksimum saydan əvvəl tətbiq edilir. Limit ilk uyğun görünən sətirlərə aiddir; artıq oxunmuş sətir də limiti tutur. Limitdən sonrakı sətirlər sorğulanmır.
- “Bütün uyğun bildirişlər” yalnız başlanğıcda DOM-da aşkar edilən sətirləri əhatə edir; pagination və avtomatik scroll yoxdur.
- Sabit fasilə 0.1–60 saniyədir. Hər fayl və tapşırıqdan sonra tətbiq edilir.
- Başlatma cavabı növbənin tamamlanmasını gözləmir. Popup və dashboard statusu yeniləyir; stop işləyən emalda aktivdir.
- Eyni tabda paralel start rədd edilir; yalnız qəbul edilən sorğunun parametrləri saxlanır və tətbiq edilir. Ayarlar alınmayanda Start bağlı qalır.
- Gizli/inaktiv sətirlər emala daxil edilmir; DOM və React açarları eyni sənəd sırası ilə yığılır. Filtrə uyğun sətir yoxdursa emal sıfır nəticə ilə tamamlanır.
- Stop cari fayl/sorğunu bitirir, lakin növbəti sorğu və oxunma mutasiyasına keçmir. Sorğular və endirmə gözləmələri vaxtla məhdudlaşdırılır.
- Eyni document daxilində başqa AVIS route-una keçmək işləyən emalı paneldən gizlətmir; popup yenidən açılsa da Stop əlçatandır.
- Browser download tamamlanmadan fayl uğurlu sayılmır. Ləğv edilmiş və ya bloklanmış endirmə oxunma əməliyyatına səbəb olmur.
- Zəruri server statusu alınmadıqda, qoşma siyahısı boş olduqda və ya task təsdiqlənmədikdə növbə xəta ilə dayanır. Boş siyahı üçün `NO_ATTACHMENTS` qaytarılır.
- AdminDocReview yalnız təsdiqlənmiş `MAIN_SIGN` endirməsindən, server `downloaded=true` təsdiqindən və aktual `reviewComplete=true` cavabından sonra complete göndərir. Son metadata-da `READ` statusu və ya `READ`/`ADMIN_DOC_REVIEW_READ` son əməliyyatı təsdiq edilməlidir.
- AdminDocReview başqa tərəfdən artıq oxunubsa mutasiya təkrarlanmır. Complete-dən sonrakı read təsdiqi ayrıca metadata poll-u ilə aparılır; actions resursunun açıq qalması tələb olunmur.
- ExamineDoc bütün qoşmaların endirilməsini və server downloaded statusunu təsdiqləyir, sonra markAsRead göndərib `isRead=true` gözləyir.
- IntDocExamine və OutDocExamine üçün ayrı endpoint-lər və server download təsdiqi tətbiq edilir; oxunma mutasiyası təxmin edilmir.

## Fayl yoxlamalarının sərhədləri

250 MiB fayl limiti `Content-Length` və faktiki oxunan stream üzrə tətbiq edilir. File Storage-dan bütöv HTTP 200 cavabı tələb olunur; 206 və Content-Range cavabları rədd edilir. ZIP üçün sıxılmış və cəmi açılmış məlumat həddi 100 MiB-dir; həddi keçən ZIP unverified kimi buraxılmır. Entry sayı 10000-dən artıq olmamalıdır. CRC32, local/central header, data descriptor, entry disk və overlap sahələri yoxlanılır. UTF-8 flag-i, CP437 və CRC ilə uyğun Unicode Path extra field-i nəzərə alınır.

ZIP-də həm ilkin, həm Unicode fayl yolu yoxlanır; mütləq yollar, `.`/`..`, boş yol hissələri, backslash, idarəetmə simvolları və təkrarlanan adlar rədd edilir. Unicode alias-ı fayl/qovluq növünü və rezerv metadata adını dəyişə bilməz. Qovluq entry-si məlumat daşıya bilməz; `META-INF/signature-.../` daxilindəki fayllar imza metadata-sı sayılmır və payload kimi yoxlanılır. İmza XML-i 2 MiB, 20000 element və 64 səviyyə ilə məhdudlaşdırılır; DTD/entity və təkrarlanan XML ID-ləri qəbul edilmir.

ADOC/BDOC genişlənməsi olan fayl adi ZIP kimi qəbul edilmir. BDOC payload faylları yoxlanılan imzanın referensləri ilə əhatə edilməlidir. Mövcud imza dəstəyi inclusive C14N, RSA-SHA512 və SHA-256/SHA-512 digest-lərlə məhduddur; transforms dəstəyi yoxdur. Sertifikat trust chain, etibarlılıq müddəti və canlı OCSP/CRL yoxlanmır. PDF yoxlaması magic header səviyyəsindədir, digər binary-lər hesabatda unverified ola bilər; server fileHash alqoritmi təxmin edilmir.

Yalnız `META-INF` qovluğunun birbaşa daxilindəki ilk uyğun signature XML yoxlanır; əlavə imzalar ayrıca təsdiqlənmir. `mimetype`, `META-INF/manifest.xml` və birbaşa signature XML faylları payload əhatəsi tələbindən kənardır. Background yenidən başladıqda yaddaşdakı endirmə təsdiqi itə bilər; təsdiq alınmasa emal oxunma əməliyyatına keçmədən xəta ilə dayanır və yenidən başladılmalıdır.

Format təsnifatı tam orijinal ada əsaslanır; saxlanacaq ad qısaldılarkən genişlənmə qorunur. PDF adı altında ZIP qəbul edilmir. XML imza hissələri seçilən Signature daxilində tələb olunan strukturla bağlanır. Confidential alias-larından hər hansı biri true-dursa fayl endirilmir; yanlış bayraq tipi rədd edilir.

İmzalama, approval, qeydiyyat, dispatch və başqa əməkdaşa yönləndirmə əməliyyatları yoxdur.

## Yoxlama

```powershell
npx playwright-core install chromium
npm run verify
npm run build:firefox
```

`verify`: strict TypeScript, Biome, Vitest, Chrome build və native Chromium sınaqları. `test:browser` həm əsas smoke, həm `browser-audit-regressions.ts` işlədir: panel input-ları, paralel start, gizli/qarışıq sətirlər, təhlükəli faylların rəddi, real download completion və SPA-dan sonra stop yoxlanılır. AVIS sorğuları yaddaşda qarşılanır; canlı hesab istifadə edilmir. Browser sınağı toolbar `activeTab` jestini əvəz etmək üçün yalnız ayrıca test build-inə AVIS host icazəsi verir. Nəticələr `test-results/browser-report.json` və `test-results/browser-audit-regressions.json` altındadır. Əvvəlki `test-results/current-audit/` defect probe-ları tarixi sübutdur; düzgün davranışı tələb edən cari regression suite `tests/` daxilindədir.

Upstream-in dəyişməz səkkiz faylı `tests/fixtures/upstream/` daxilində saxlanılıb. Provenance testləri hash/blob/tree uyğunluğunu qoruyur; düzəldilmiş runtime-ın legacy xətaları təkrar etməsi tələb olunmur. Mövcud lokal upstream klonunu ayrıca yoxlamaq üçün:

```powershell
npm run audit:upstream -- .migration/source-review
```

Texniki axın: [ARCHITECTURE.md](ARCHITECTURE.md). Mənbə keçidi: [MIGRATION.md](MIGRATION.md).
