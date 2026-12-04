# AVIS/KARG Browser Extension 2.1.1

Hazır paketlər və quraşdırma: [releases/](releases/README.md). Mənbədən build üçün:

```powershell
npm ci
npm run build
```

Chrome-da `chrome://extensions` səhifəsində Developer mode aktiv edib `.output/chrome-mv3` qovluğunu **Load unpacked** ilə yükləyin. AVIS portalının `https://avis2.taxes.gov.az/member/tasks` səhifəsini açın və extension ikonuna basın.

- Seçilmiş task növləri işlənir. Maksimum say ilk uyğun görünən sətirlərə tətbiq edilir; artıq oxunmuş sətirlər də həmin saya daxildir.
- Limitsiz seçim yalnız görünən DOM sətirlərini əhatə edir; başqa səhifələr avtomatik açılmır.
- Fasilə 0.1–60 saniyə aralığındadır. Ayarlar popup və dashboard üçün eyni sxemlə saxlanır.
- **İdarə panelini aç** seçilmiş AVIS tabı üçün ayrıca dashboard açır.
- **Təhlükəsiz dayandır** cari əməliyyat bitdikdən sonra növbəti sorğunun və oxunma əməliyyatının qarşısını alır. Panel statusu emal boyunca yenilənir.
- Ayarlar yüklənməyincə Start bağlıdır; eyni taba paralel start parametrləri dəyişə bilmir. SPA ilə başqa AVIS səhifəsinə keçəndən sonra da Stop işləyir.
- Gizli sətirlər limitə daxil edilmir. Faylın formatı tam orijinal ada görə yoxlanır; imzasız konteyner, PDF adı altında ZIP və yarımçıq HTTP cavabı rədd edilir.
- Endirmə brauzerdə tamamlanmalıdır. Ləğv edilmiş, bloklanmış və ya təsdiqlənməmiş endirmə oxunma əməliyyatına səbəb olmur.
- Boş qoşma siyahısı, zəruri status xətası və server təsdiqinin olmaması ayrıca xəta kimi göstərilir.
- İcazələr: `activeTab`, `scripting`, `storage`, `downloads`. `downloads` endirmənin tamamlanmasını müşahidə etmək üçündür; geniş host icazəsi yoxdur.

Firefox build: `npm run build:firefox`. Tam yoxlama: `npm run verify`.

İmzalama, approval, qeydiyyat və yönləndirmə əməliyyatları başladılmır. BDOC üzrə yalnız dəstəklənən imza/digest uyğunluğu yoxlanır; sertifikat trust chain və revocation təsdiqi aparılmır. Bütün formatlar üçün tam sənəd validatoru yoxdur.

Ətraflı quraşdırma, testlər və məhdudiyyətlər [README.md](README.md), bütün 29 audit düzəlişi [AUDIT-FIXES.md](AUDIT-FIXES.md) daxilindədir. Orijinal README dəyişməz olaraq `tests/fixtures/upstream/README-EXTENSION.md` daxilində saxlanılır.

Sonrakı 25 tapıntı üzrə 2.1.1 düzəlişləri [AUDIT-FIXES-CURRENT.md](AUDIT-FIXES-CURRENT.md) daxilindədir.

Davam edən auditin yekun düzəlişləri və son yoxlama nəticələri [DEEP-AUDIT-2026-12-04.md](DEEP-AUDIT-2026-12-04.md) daxilindədir.
