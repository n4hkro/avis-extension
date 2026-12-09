# Extension master-agent promptunun hazırlıq və yoxlama qeydi

**Tarix:** 09.12.2026. **Hazırlanan sənəd:** [EXTENSION-MASTER-AGENT-PROMPT.md](EXTENSION-MASTER-AGENT-PROMPT.md).

İstifadəçi `C:\Users\Acer\Desktop\hesabat\docs\HESABAT-MASTER-AGENT-PROMPT.md` nümunəsinə bənzər, extension repository-sinin dərin auditi və tapılan problemlərin aradan qaldırılması üçün ətraflı fayl istədi. Bu işdə audit icra edilmədi; cari repo oxunaraq ona uyğun icra təlimatı və bu hazırlıq qeydi yaradıldı. Bu tapşırıq çərçivəsində məhsul mənbəsi, test, config, versiya və paket dəyişdirilmədi. Hazırlıq davam edərkən işçi ağacında ayrıca 2.2.21 yenilənməsi müşahidə edildi; ona toxunulmadı.

## Oxunan mənbələr və hazırlığın əhatəsi

- HESABAT nümunəsinin məhsul müqaviləsi, başlanğıc inventarı, sübut/status modeli, konkret kod nöqtələri, limit cədvəli, test/native/release və təhvil quruluşu nəzərdən keçirildi. Onun Rust/Go/WhatsApp/RDS/EXE tələbləri extension-a daşınmadı.
- Repo kökündəki `AGENTS.md` oxundu. Cari scope: 2.2.19-dan etibarən yalnız Chrome MV3, `npm run verify`, `python scripts/package-release.py`; şəxsi capture/sənəd/credential paketlərdən kənarda qalır.
- `README.md`, `README-EXTENSION.md`, `ARCHITECTURE.md`, cari və tarixi `releases/README.md`, 2.2.19/2.2.20 audit qeydləri, sonradan yaranan 2.2.21 qeydi, `package.json`, lockfile metadata-sı, WXT/Vitest/TypeScript/Biome config-ləri və `.gitignore` nəzərdən keçirildi. Böyük tarixi sənədlərin hamısının hər sətri üzrə yeni audit aparıldığı iddia edilmir.
- `src/background/portal-controller.ts`, `download-tracker.ts`, `settings-repository.ts`, background/download-bridge entrypoint-ləri, shared protocol/messaging/portal/run-presentation və task settings/types oxundu.
- `src/entrypoints/console.ts` üçün funksiya/limit inventarı və əsas hissələr araşdırıldı: launch, safety/config, session continuity, timed/fetch/stream/request, file processing, metadata recheck, read endpoint-ləri/confirmation, download bridge, signature verification və final report. Parserlərin və bütün formatların tam doğruluğu yoxlanmadı.
- Popup/dashboard async state və polling nöqtələri, badge/discovery məsuliyyəti, test helpers, optional capture env-ləri, browser skriptlərinin native launch/host grant/network/output yolları və packager/extractor oxundu. `tests/fixtures/upstream/source.json` və sintetik format fixture README-si də yoxlanıldı.
- Fayl inventarı, branch/HEAD/status, lokal alət versiyaları, seçilmiş source hash-ləri, əvvəlki summary fingerprint-ləri və hazır Chrome ZIP/build uyğunluğu yalnız oxuma əməliyyatları ilə yoxlanıldı.
- Canlı sayt, OpenAI/başqa xarici xidmət və upstream-in cari internet vəziyyəti araşdırılmadı. Prompt rəsmi API/vulnerability barədə yeni iddia etmir; gələcək agentdən belə iddia lazım olduqda cari rəsmi mənbəni yoxlamasını tələb edir.

## Başlanğıc repository vəziyyəti

| Sahə | Hazırlıqda müşahidə |
| --- | --- |
| Repo | `C:\Users\Acer\Desktop\extension` |
| Branch | `main` |
| HEAD | `8148194` — `Release 2.2.19 Chrome attachment validation fixes` |
| İşçi version | İlk oxumada `2.2.20`; sonrakı oxumada `package.json`, `wxt.config.ts` və build manifest-də `2.2.21` |
| Tracked fayl sayı | 177 |
| Node / npm / Python | `v26.13.1` / `11.20.0` / `3.15.2` |
| Production manifest | MV3; `activeTab`, `scripting`, `storage`, `downloads`; `host_permissions` yoxdur |
| Köhnə capture root | `catched/catcher-AI-f2aada23` mövcud deyil |
| Yeni private replay yolları | `.migration/reaudit-captures/index.json` və `examinedoc-fixture.json` mövcuddur; hazırlıqda onların sənəd məzmunu oxunmadı/replay edilmədi |

Başlanğıcda dəyişdirilmiş tracked fayllar:

```text
ARCHITECTURE.md
README-EXTENSION.md
README.md
package-lock.json
package.json
releases/README.md
releases/SHA256SUMS.txt
scripts/browser-attachments.ts
src/entrypoints/console.ts
wxt.config.ts
```

Başlanğıcda mövcud untracked fayllar:

```text
ATTACHMENT-REAUDIT-2.2.20.md
releases/avis-assistant-2.2.20-chrome-mv3.zip
tests/attachment-final-review.test.ts
tests/attachment-namespace-regressions.test.ts
```

Bunlar istifadəçinin mövcud işçi vəziyyəti sayıldı və qorundu. Sonrakı status yoxlamasında ayrıca `ATTACHMENT-REAUDIT-2.2.21.md` də yarandı. Yeni `docs/` faylları bu işdən ayrıdır. Prompt gələcək icrada yalnız HEAD checkout-u və ya destructive cleanup ilə həmin işi itirməməyi tələb edir.

2.2.21 audit qeydi oxunduğu anda “Yoxlamalar davam edir” deyirdi; həmin snapshot-da 2.2.21 ZIP-i və final summary/package JSON-u yox idi. Bu, sonrakı vəziyyət haqqında iddia deyil. Həmin işin tamamlanması gözlənilmədi və testləri idarə edilmədi; prompt cari audit/validation-u icra başlananda yenidən oxumağı tələb edir.

## Seçilmiş cari fingerprint-lər

Raw fayl baytları SHA-256 ilə ölçülüb; line-ending normallaşdırması bu əsas fingerprint-lərə tətbiq edilməyib. Mənbə fingerprint-ləri artıq 2.2.21 yenilənməsini daşıyan işçi fayllara, ZIP fingerprint-i isə ayrıca 2.2.20 artefaktına aiddir. Bunlar hazırlıq snapshot-ıdır, gələcək audit başlamazdan əvvəl yenidən ölçülməlidir.

| Yol | Bayt | SHA-256 |
| --- | ---: | --- |
| `package.json` | 1533 | `e296b47fcd8b544f827b3ccf2fb79b76b29aaf3d1db8ab980ba1147523826db9` |
| `package-lock.json` | 114975 | `861f6a40b1843a477d85e256fc26909b9c93b87f813eb771c1e24a4d45e3e15b` |
| `wxt.config.ts` | 767 | `3903a2cdcfbbfbb1a62b33dfe138f70d94bd28fd6ab0d8ffbdf6527270b94f4f` |
| `src/entrypoints/console.ts` | 229457 | `7c8a19757e6f061f014fbe8811d2c1943beadf158368f133691f313f20e5b4cb` |
| `src/background/download-tracker.ts` | 9414 | `181b602787ee5c3cedd18c403ac8654f6d9a015f5725505fbcdc64134dd58d1e` |
| `scripts/browser-attachments.ts` | 41583 | `ced575ec5d983ec1e3fde3c8bbb414148ef66ac0be9e0f3fd1a889c72c39261d` |
| `scripts/package-release.py` | 4313 | `1e230192037cd76dc2d4a6b832e23d1089e008e9c925eb23f1191125ef0acfc1` |
| `releases/avis-assistant-2.2.20-chrome-mv3.zip` | 191324 | `0f5a037b2b26433d4a156a002dfc7d1ba1114f301de5ce8f3fde9a81f687ec6f` |

## Əvvəlki test sübutlarının sərhədi

`ATTACHMENT-REAUDIT-2.2.20.md` və mövcud `test-results/reaudit-2.2.20-summary.json` aşağıdakı **əvvəlki icra** məlumatlarını saxlayır:

- `verifyExitCode: 0`, TypeScript/Biome və Chrome build uğuru; lint 73 fayl.
- 1 232 keçən test, 37 testli fayl; yeni regression 25; köhnə capture korpusu üçün 1 unavailable suite.
- Chromium `159.0.8154.6`, 119 regression, 105 attachment flow.
- 192 təsdiqlənmiş disk faylı, bunlardan 16 orijinal arxiv response-u; əlavə 1 məcburi suffix dəyişmə ssenarisi.
- `noLiveAvisOperations: true`, boş browser-error siyahısı.
- Əvvəlki paket report-u 43 dəyişməyən köhnə paket və 47 private needle yoxlaması qeyd edir.

Hazırlıqda bu testlər təkrar işlədilmədi; rəqəmlər cari auditin pass sayı deyil. Əvvəlki private needle yoxlaması da yenidən icra edilmədi.

Summary-dəki beş source fingerprint-in müqayisəsi:

| Mənbə | Əvvəlki qeydə uyğunluq |
| --- | --- |
| `src/entrypoints/console.ts` | Uyğun deyil |
| `scripts/browser-attachments.ts` | Uyğun deyil |
| `wxt.config.ts` | Uyğun deyil |
| `package.json` | Uyğun deyil |
| `tests/attachment-final-review.test.ts` | Uyğundur |

Hash müqayisəsi case-insensitive də yoxlandı. Uyğun gəlməyən dörd fayl üçün LF və CRLF normallaşdırılmış variantlar da əvvəlki hash-i vermədi. Fərq ayrıca 2.2.21 işçi yenilənməsi ilə birlikdə müşahidə edildi; hər bayt dəyişikliyinin mənşəyi ayrıca araşdırılmadı. Bu müşahidə runtime bug-u və ya package korlanması nəticəsi deyil. 2.2.20 summary-sinin daha yeni mənbə üçün birbaşa sübut olmadığını göstərir.

2.2.20 Chrome ZIP read-only yoxlandı: müqayisə anında ZIP CRC uğurlu idi, 12 üzvün adları `.output/chrome-mv3` fayl siyahısı ilə eyni və hər üzvün baytları həmin build faylı ilə tam uyğun idi. ZIP-in SHA-256-si yuxarıdadır. Daha sonra həmin output-un manifest-i 2.2.21 oldu; əvvəlki byte müqayisəsi yenilənmiş build-ə aid edilmir. **Bu sənəd hazırlığı cari mənbə → final build/release əlaqəsini təsdiqləmir.**

Bu səbəbdən master prompt əvvəlki sübutu qoruyub cari mənbədə yeni baseline, son fix-lərdən sonra bütöv verify və eyni artefakta bağlı release validation tələb edir.

## Promptda seçilən araşdırma nöqtələrinin statusu

25 başlanğıc nöqtəsi cari funksiyalar və kod quruluşundan çıxarılıb. Məsələn adi `delay` ilə `timed` fərqi, per-tab start lock, in-memory download watches, reply data cast-i, first-signature selection, sabit QA output yolları və packager-də `assert` istifadəsi statik müşahidədir. Onların məhsul təsiri, trigger-i və fix ehtiyacı gələcək reproduksiya ilə müəyyənləşdirilməlidir.

Sənəd əvvəlki release-lərin artıq həll etdiyi HTML/JSON/Word namespace, manifest revalidation və native suffix yoxlamalarını yeni təsdiqlənmiş bug kimi təqdim etmir. Həmin sahələr üçün regression-un qorunmasını və çatışmayan boundary-lərin araşdırılmasını tələb edir.

## Hazırlıqda icra edilməyənlər

- `npm ci`, `npm test`, `npm run verify`, yeni WXT build və yeni paketləmə.
- Native Chromium və production activeTab sınağı; yeni UI screenshot və load/soak ölçüləri.
- Private sənəd replay-i, arxiv çıxarılması, token/credential analizi və private-needle scan.
- Canlı AVIS login, fayl endirməsi, server read/workflow mutation-u.
- Cari dependency vulnerability/upstream web auditi, publish/push/merge.
- Runtime/test/config fix-i və release version dəyişikliyi.

## Sənəd yoxlaması

- Master promptun 16 əsas bölməsi və 25 konkret araşdırma nöqtəsi ardıcıl nömrələnib; markdown code fence-ləri bağlanır, UTF-8 replacement simvolu və sətirsonu boşluq yoxdur.
- Hər iki sənədin lokal markdown linkləri və yoxlanan 20 konkret `src/`, `tests/`, `scripts/` yolu mövcuddur. Pattern-lər və gələcək run/output yolları mövcud fayl iddiası sayılmayıb.
- Yeddi PowerShell nümunəsi PowerShell parser-i ilə **icra edilmədən** parse edildi: sintaksis xətası yoxdur. Script adları, env-lər və mövcud packager/extractor arqumentləri mənbə ilə tutuşduruldu. Bu, həmin əmrlərin runtime qəbulundan keçdiyi demək deyil.
- `git diff --check` keçdi. Yeni markdown-ların whitespace/encoding/link yoxlaması ayrıca aparıldı; onların untracked olması git yoxlaması ilə əhatə olunduğu iddiası yaratmır.
- Yuxarıdakı səkkiz source/package fingerprint-i sənədlər yazıldıqdan sonra təkrar müqayisədə eyni idi. Paralel 2.2.21 hesabatı və dəyişən build bu sabit fingerprint siyahısına daxil deyil. Sənəd işində yalnız iki `docs/` faylı yaradıldı.

Bu hazırlıq qeydi gələcək audit nəticəsi ilə əvəz edilmir; gələcək icra ayrıca run ID və sübut yaradır.
