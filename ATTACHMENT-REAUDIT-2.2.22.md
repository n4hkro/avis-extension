# Dərin audit və Chrome MV3 buraxılışı — 2.2.22

Bu qeyd 2026-12-09 tarixində cari işçi ağacında aparılmış auditin nəticəsidir. Cari dəyişikliklər saxlanılıb; Firefox build və paketləməsi aparılmayıb.

## Tapıntılar və düzəlişlər

- Portal üçün təhlükəsiz dayandırma artıq yalnız tab nömrəsinə əsaslanmır. Səhifə sənədinin identikliyi və aktiv run identikliyi statusla yenidən yoxlanır, Chrome `documentId` hədəfi istifadə olunur və MAIN injection həmin iki açarı təkrar təsdiqləyir. Köhnə panel və ya dəyişmiş SPA sənədi yeni run-u dayandıra bilmir.
- Popup və dashboard dayandırma sorğusuna statusdan alınan sənəd/run açarlarını əlavə edir; test harness və native attachment stop ssenarisi də eyni protokoldan istifadə edir.
- Service worker cavablarının `data` hissəsi artıq request tipinə görə Zod sxemi ilə yoxlanır. Portal statusu, settings və start/stop cavabları səhv formadadırsa UI-a ötürülmür.
- MAIN download bridge cavab envelope-ini və uğurlu cavab məlumatının obyekt olmasını yoxlayır; saxta/malformed `postMessage` cavabı endirmə kimi qəbul edilmir.

## Sübut sərhədi

`npm run verify` TypeScript, Biome, Vitest, Chrome MV3 build-i və Playwright Chromium smoke/audit/dashboard/attachment ssenarilərini əhatə edir. Bu ssenarilər lokal fixture və modelləşdirilmiş AVIS axınlarıdır. Canlı AVIS hesabı ilə təsdiq aparılmayıb və bu qeyd canlı AVIS təsdiqi iddia etmir.

Yekun nəticə: `npm run verify` — 39 test faylı keçdi, 1 fayl skip oldu; 1,253 test keçdi, 2 test skip oldu. 119 browser audit ssenarisi keçdi, browserErrors boş oldu. Chrome MV3 paketi `releases/avis-assistant-2.2.22-chrome-mv3.zip`, 193,248 bayt, SHA-256 `4d5ce08ff7c4c9a7ebdf2c5904dd0dd9a799eca1392428d3d1da099e72144f1a`-dır. Paket 12 build üzvü ilə bayt-bayt uyğundur; əvvəlki 45 paket dəyişməyib. Detal `releases/README.md`, `releases/SHA256SUMS.txt` və `test-results/reaudit-2.2.22-packages.json` fayllarındadır.

## Qalan məhdudiyyətlər

- Canlı AVIS backend, real hesab sessiyası və real server cavabları yoxlanmayıb.
- Chromium native yoxlaması Playwright-ın lokal Chromium binary-si ilə aparılır; ayrıca sistem Chrome executable-i aşkar edilməyib.
- Release paketinin ZIP bütövlüyü və build üzvləri yoxlanır; quraşdırılmış Chrome profilində uzunmüddətli istifadə sınağı aparılmır.
