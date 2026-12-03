# AVIS/KARG Attachment Assistant — TypeScript

Orijinal Chrome/Chromium extension-un tam TypeScript köçürməsi.
Mənbə commit-i: `007fc23e0ccd9bace41eac28702508fc90a41ac3`.

V11 mühərrikinin bütün **49 adlı funksiyası**, popup, task etiketləri, API
ardıcıllığı və hesabatları saxlanılıb. Əsas mühərrik də TypeScript-dir;
`public/` altında köhnə JavaScript mühərriki qalmayıb. Brauzer skriptləri build-də yaranır.

Toolbar upstream-dəki eyni **360 px popup**-u açır. Əvvəlki yerli React
dashboard-un bütün faylları da dəyişdirilmədən saxlanılıb və ayrıca yığılır.

Seçilmiş taskType-lar işlənir; “Bütün uyğun bildirişlər” deaktivdirsə,
mühərrik uyğun tapşırıqları təyin olunan saya qədər məhdudlaşdırır. Limitə
çatdıqdan sonra siyahıdakı növbəti tapşırıqların API-si çağırılmır. Sabit fasilə
tətbiq olunur.

## Quraşdırma

Tam development/test toolchain üçün Node.js **22.22.2**, **24.15.0** və ya
**26+** uyğun budaqları tələb olunur; dəqiq range `package.json` daxilindədir.
Node.js **26.13.1** və npm **11.20.0** ilə yoxlanılıb.
Asılılıqların dəqiq versiyaları `package-lock.json` daxilində saxlanılır.

```powershell
npm ci
npm run build
```

1. Chrome-da `chrome://extensions` səhifəsini açın.
2. **Developer mode** aktiv edin.
3. **Load unpacked** ilə `.output/chrome-mv3` qovluğunu seçin.
4. AVIS/KARG portalında `/member/tasks` səhifəsini açın.
5. Extension ikonundan orijinal paneli açın.

Manifest repo kökündə deyil, `.output/chrome-mv3/manifest.json` daxilindədir.
Ad, təsvir, `1.2.0` versiyası, popup ünvanı və üç icazə upstream-lə eynidir.
İnkişaf rejimi üçün `npm run dev` işlədin.

## Yoxlama

```powershell
npm run typecheck
npm run lint
npm test
npm run build
```

Brauzer yoxlaması üçün bir dəfə Chromium quraşdırın:

```powershell
npx playwright-core install chromium
npm run test:browser
```

Bütün mərhələlər üçün `npm run verify` işlədin.
Nəticə: **147 test**, strict TypeScript/lint/build və Chromium yoxlamaları keçir.

- Üç skriptin icra sintaksisi yoxlanılır; mühərrikdə yalnız mövcud task filtri
  və say ayarları işlək vəziyyətə gətirilib.
- Səkkiz orijinal faylın Git blob-ları və bütöv Git tree-si dəqiq yoxlanılır.
- Popup CSS-i bayt-bayt, Chromium şəkilləri də tam eynidir.
- HTTP, endirmə, fasilə, log, hesabat, xəta və dayandırma nəticələri müqayisə edilir.
- ZIP/CRC32, deflate və həqiqi RSA-SHA512 imzalı test BDOC-u yoxlanılır.
- Yığılmış MV3 extension, dashboard və service worker Chromium-da açılır.
- Təyin olunan bildiriş sayı limiti real Chromium-da yoxlanılır.

AVIS sorğuları test cavabları ilə qarşılanır; canlı hesaba sorğu göndərilmir.
Popup browser API sərhədi emulyasiya edilir; native MV3 yüklənməsi və
dashboard mesajlaşması ayrıca real extension API-ləri ilə yoxlanır.
Nəticələr və müqayisə şəkilləri `test-results/` altında yaradılır və git-ə daxil edilmir.

## Fayl xəritəsi

| Orijinal | Qarşılıq |
| --- | --- |
| `console.js` | `src/entrypoints/console.ts` → `console.js` |
| `popup.js` | `src/entrypoints/popup/main.ts` |
| `popup.html`, `popup.css` | `src/entrypoints/popup/index.html`, `style.css` |
| `tasktype-badges.js` | `src/entrypoints/tasktype-badges.ts` |
| `manifest.json` | `wxt.config.ts` → build manifest-i |
| Portal tipləri | `src/features/task-processing/engine-types.ts` |
| Əvvəlki dashboard | `src/entrypoints/dashboard/` |
| Tam mənbə snapshot-u | `tests/fixtures/upstream/` |

Snapshot-un səkkiz faylı, ölçüləri, SHA-256 və Git blob/tree ID-ləri
`source.json`-da qeydə alınıb. Nüsxələr Git obyektlərindən sətirsonu çevrilmədən alınıb.
Fixture `*.js.txt` faylları production build-ə daxil edilmir.

GitHub mənbəyi ilə müqayisəni təkrarlamaq üçün:

```powershell
git clone https://github.com/orkhust/avis.git .migration/source-review
npm run audit:upstream -- .migration/source-review
```

Əmr klonun commit/tree-sini, səkkiz faylın Git obyektlərini, snapshot-ların
baytlarını və üç skriptin icra ağacını tutuşdurur. Bütün adlı funksiyaların
orijinal və TypeScript sətir nömrələri `test-results/upstream-audit.json`-da
yazılır. Klonun HEAD-i başqa commit olarsa audit dayanır; yeni mənbə ayrıca
incələnməlidir. Adi `npm run verify` üçün klon və şəbəkə tələb olunmur.

## İcazələr və əməliyyatlar

`activeTab`, `scripting`, `storage` saxlanılıb; host icazəsi əlavə edilməyib.
Orijinal popup aktiv tab ilə, əvvəlki dashboard ayrıca `targetTabId` ilə işləyir.
Dashboard-un mövcud origin/route/sender yoxlamaları saxlanılıb.

Yalnız upstream-dəki AdminDocReview downloaded/complete PUT-ları və
ExamineDoc markAsRead POST-u qalır. İmzalama, təsdiqləmə, qeydiyyat,
dispatch və əməkdaşa yönləndirmə əlavə edilməyib.

Dərin analiz və saxlanmış mənbə xüsusiyyətləri: **MIGRATION.md**.
Texniki quruluş və dashboard ünvanı: **ARCHITECTURE.md**.
