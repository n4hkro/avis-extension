# AVIS/KARG Browser Extension

Bu extension repodakı tam V11 `console.js` emal məntiqini Chrome/Chromium brauzerində açılan paneldən başladır. Orijinal 2,386 sətirlik skriptin emal məntiqi saxlanılıb; panel parametrləri və təhlükəsiz dayandırma nöqtələri üçün inteqrasiya əlavə edilib.

## Fayllar

- `manifest.json` — Manifest V3 konfiqurasiyası.
- `popup.html`, `popup.css`, `popup.js` — seçim və idarəetmə paneli.
- `console.js` — V11-in tam mənbə faylı və extension parametrləri ilə inteqrasiya.

## Quraşdırma

1. Reponu kompüterə clone edin və ya ZIP kimi endirin.
2. Chrome-da `chrome://extensions` səhifəsini açın.
3. **Developer mode** seçimini aktiv edin.
4. **Load unpacked** düyməsini basıb repodakı qovluğu seçin (manifest.json repo kökündədir).
5. AVIS/KARG portalına daxil olun və `/member/tasks` tapşırıqlar səhifəsini açın.
6. Extension ikonuna klikləyin, taskType-ları seçin, say və fasiləni təyin edin, **Emalı başlat** düyməsini basın.

## Bildiriş siyahısında taskType göstəricisi

Extension panelini `/member/tasks` səhifəsində açdıqda hər tapşırıq sətrində seçim/checkbox sütunu ötürülərək ilk uyğun məzmun xanasının solunda `data-row-key`/React row key məlumatından çıxarılan taskType kiçik, yaşıl və kiçik hərflərlə göstərilir. Etiket yalnız vizual məlumatdır: API çağırmır, tapşırığın məzmununu dəyişmir və React cədvəli yenilənəndə `MutationObserver` ilə yenidən tətbiq olunur.

## Parametrlər

- **Task type:** `AdminDocReview`, `ExamineDoc`, `IntDocExamine`, `OutDocExamine` növlərindən biri və ya bir neçəsi.
- **Bildiriş sayı:** “Bütün uyğun bildirişlər” seçildikdə limit yoxdur; əks halda 1–100000 arası say.
- **Fasilə:** 0.1–60 saniyə arası sabit fasilədir. Hər faylın emalından və hər tapşırıqdan sonra tətbiq olunur. Təsadüfi vaxtlandırma və avtomatlaşdırmanı gizlətmə funksiyası yoxdur.
- **Təhlükəsiz dayandır:** cari HTTP sorğusunu zorla ləğv etmir; sorğu bitdikdən sonra növbəti fayl və ya tapşırıq başlamır.

## Təhlükəsizlik

Extension yalnız `activeTab`, `scripting` və `storage` icazələrindən istifadə edir; geniş host icazələri və ayrıca token saxlanması yoxdur. Mövcud skriptin qaydaları qorunub: oxunma mutasiyaları müvafiq server təsdiqlərindən sonra göndərilir; imzalama, təsdiqləmə, qeydiyyat, dispatch və başqa əməkdaşa yönləndirmə əməliyyatları başladılmır. Portalın istifadə qaydalarına və təşkilatınızın avtomatlaşdırma siyasətinə əməl edin.
