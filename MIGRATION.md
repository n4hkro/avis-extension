# Mənbə keçidi və audit düzəlişləri

Başlanğıc mənbə: `orkhust/avis`, commit `007fc23e0ccd9bace41eac28702508fc90a41ac3`, tree `4c928451004621200246b72ddd2ff1e773a11bf7`.

İlkin TypeScript köçürməsində mənbənin runtime davranışı saxlanılmışdı. Sonrakı 29 tapıntılı audit köhnə davranışda da funksional xətalar olduğunu göstərdi. Version 2.1 həmin problemləri məqsədli dəyişikliklərlə aradan qaldırır; executable AST və popup şəkillərinin legacy ilə tam eyni olması artıq tələb deyil.

## Dəyişməz mənbə sübutu

Səkkiz orijinal fayl `tests/fixtures/upstream/` daxilindədir. JavaScript mənbələri `.js.txt` kimi saxlanılır və production build-ə daxil edilmir. `source.json` faylların ölçü, sətir sayı, SHA-256 və Git blob/tree ID-lərini qeyd edir. Provenance testləri bu dəyərləri və bütöv tree-ni şəbəkəsiz yoxlayır.

```powershell
npm run audit:upstream -- .migration/source-review
```

Bu əmr lokal klonun HEAD/tree və committed Git obyektlərini yoxlayır; klonu dəyişdirmir və şəbəkəyə çıxmır. Hesabat `test-results/upstream-audit.json` daxilində orijinal və cari runtime hash-lərini, funksiya inventarını və dəyişiklik faktını qeyd edir. Funksiya inventarı məlumat xarakterlidir: 2.1.1-də fayl adının kəsilməsini aradan qaldıran dəyişiklikdən sonra istifadəsiz qalan safeText helper-i çıxarılıb, yeni təsdiq və limit köməkçiləri əlavə olunub. Popup idarəetməsi vahid background protokoluna bağlanıb.

## Cari yoxlama müqaviləsi

`npm run verify` TypeScript, lint, testlər, build və native Chromium yoxlamasını işlədir. Testlər legacy xətalarını təkrar etməyi tələb etmir: stop, browser download completion, server confirmation, imzasız payload, yaddaş/vaxt limitləri və UI nəticələri müstəqil assertion-larla yoxlanır.

API yolları dörd dəstəklənən task növü üçün saxlanılır. Yeni approval/sign/register/dispatch/routing əməliyyatı əlavə edilməyib. Əsas dəyişikliklər: düzgün launch acknowledgement, stop yoxlamaları, real endirmə təsdiqi, məcburi status, aktual actions/token, boş qoşma üçün ayrıca nəticə, ADOC/BDOC və ZIP bütövlük sərtləşdirməsi, UI və Firefox MV2 düzəlişləridir.

İlkin audit tarixi qeyd kimi [REPO-AUDIT.md](REPO-AUDIT.md), nömrələnmiş düzəliş xəritəsi [AUDIT-FIXES.md](AUDIT-FIXES.md), cari istifadə təlimatı [README.md](README.md) daxilindədir. `test-results/deep-audit/` altındakı əvvəlki defect-probe skriptləri tarixi sübutdur və cari regression suite kimi işlədilməməlidir.

4 dekabr 2026 tarixli sonrakı 25 tapıntı 2.1.1-də ayrıca aradan qaldırılıb; xəritə [AUDIT-FIXES-CURRENT.md](AUDIT-FIXES-CURRENT.md) daxilindədir. `test-results/current-audit/` ilkin səhvləri sübut edən probe-ları saxlayır; onların yerinə düzgün davranış assertion-ları `tests/` və `scripts/browser-audit-regressions.ts` daxilində daimi suite-ə keçirilib.

Davam edən auditin üç mərhələsi və yarımçıq qalan mərhələnin yekunu [DEEP-AUDIT-2026-12-04.md](DEEP-AUDIT-2026-12-04.md) daxilindədir. Əlavə privacy/status/kimlik yoxlamaları, sənədə bağlı launch, ardıcıl dashboard poll-u və ZIP/XML sərtləşdirmələri eyni 2.1.1 iş ağacına daxildir. Yeni regression-lar `tests/continuous-audit-regressions.test.ts`, `tests/integrity-adversarial.test.ts` və native Chromium suite-ində saxlanır.
