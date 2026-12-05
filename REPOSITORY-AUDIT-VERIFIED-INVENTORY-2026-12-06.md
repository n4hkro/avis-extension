# Repository audit inventarı — 6 dekabr 2026

Audit olunan başlanğıc commit: `c5715ad454700ca3fba0824d42956ea286ec980a`.
Başlanğıcda 131 tracked fayl, təmiz index və iş ağacı var idi. Aşağıdakı ölçü,
sətir və SHA-256 dəyərləri həmin faylların iş ağacındakı baytlarına aiddir.
Yekun müqayisədə bu 131 faylın hamısı dəyişməz qalıb. Sətir sayı boş sətirləri
də əhatə edir; binary ZIP üçün sətir sayı tətbiq edilmir.

[Audit hesabatı](REPOSITORY-AUDIT-VERIFIED-2026-12-06.md) modul müqavilələrini,
faktiki test nəticələrini, təhlükəsizlik triage-ını və məhdudiyyətləri saxlayır.
Logların UTC tarixi 5 dekabrdır; faylın 6 dekabr etiketi sessiyada verilən tarixdir.

| Kod | Say | Yoxlama və nəticə |
|---|---:|---|
| S | 65 | 58 aktiv mənbə/test/helper/script və 7 konfiqurasiya: bütün 21695 sətir oxunub; riskli budaqlar testlərlə tutuşdurulub. Yeni təsdiqlənmiş xəta yoxdur. |
| D | 5 | Aktiv README-lər, arxitektura, migration və release təlimatı tam oxunub; cari davranış və test sərhədləri ilə tutuşdurulub. |
| H | 19 | Əvvəlki audit və capture hesabatları tarixi sübutdur. UTF-8 mətn, yerli Markdown keçidləri, fayl bütövlüyü və cari sənədlərə bağlanması yoxlanıb. Bütün mətnin bu auditdə sətir-sətir oxunduğu iddia edilmir; iki düzəliş xəritəsi ayrıca tam oxunub. Tarixi nəticələr təzə nəticə kimi təqdim edilmir. |
| B | 30 | Binary release ZIP: SHA-256, CRC, unikal/təhlükəsiz entry yolları, manifest versiyası və icazələri yoxlanıb. 2.2.12-nin hər iki paketindəki 12 fayl təzə build ilə bayt-bayt eynidir. Köhnə paketlərin davranışı ayrıca işə salınmayıb. |
| F | 9 | Səkkiz dəyişməz upstream faylı və source.json: provenance testləri ilə ölçü/hash/blob/tree yoxlanıb. Böyük legacy mənbələri production kodu deyil; təkrar funksional audit əvəzinə pinned mənbə ilə bütövlük yoxlaması aparılıb. Metadata, manifest və README də oxunub. |
| L | 1 | Generated lockfile: npm ci, npm audit, package versiyası, dəqiq birbaşa asılılıqlar, registry URL və integrity yoxlanıb. İnsan tərəfindən bütün generated sətrlərin oxunduğu iddia edilmir. |
| C | 1 | SHA256SUMS bütün 30 tracked ZIP ilə tam tutuşdurulub; çatışmayan/artıq arxiv yoxdur. |
| E | 1 | Bir LF-dən ibarət, istifadə olunmayan upstream placeholder; nə konfiqurasiya kimi yüklənir, nə runtime girişi kimi işlənir. |

Ignored `node_modules/`, `.wxt/`, `.output/`, `.migration/`, `test-results/`,
lokal capture materialları və browser profilləri tracked mənbə inventarına daxil
deyil. Dependency-lər lock/install/audit, build çıxışları manifest və paket
müqayisəsi, capture isə 43 lokal replay testi ilə ayrıca yoxlanıb. Özəl capture
məzmunu və credential-lər bu sənədlərə köçürülməyib.

## Başlanğıc fayllar

| Yol | Bayt | Sətir | Status | SHA-256 |
|---|---:|---:|:---:|---|
| `.gitattributes` | 109 | 4 | S | `fd63ef4972695d49dd417d1d3ab75877eec22aadadb4920713c0abb6ca7eed17` |
| `.gitignore` | 192 | 10 | S | `e92d45e2f36e2f586c7386713c02fe00d6ef05406611cfb04c367d293e5cd816` |
| `ARCHITECTURE.md` | 19670 | 88 | D | `40d39ef065dec5313020121299b953df420d98299f7034143c30d306c3402e6e` |
| `AUDIT-FIXES-CURRENT.md` | 9450 | 55 | H | `b4643d2d819866481d6063b2820dd72b561b2b0cf4e3eaa8328b980e0ea9a6b4` |
| `AUDIT-FIXES.md` | 8674 | 61 | H | `9f7234b73b2c73aebfa335617675fcada08578846c80b1680b3e80114f3def1b` |
| `AVIS-CAPTURE-ANALYSIS.md` | 23363 | 102 | H | `a261966f6c230a4117d9c5f8cbc7f822c46f141543d2428537aa9faf8b6e60c6` |
| `AVIS-CAPTURE-AVAILABILITY-REVIEW.md` | 10616 | 85 | H | `e50d90a261105e1a60b16cab6f775b878aca23d641ded1f117be859842c1ed53` |
| `AVIS-CAPTURE-COMPLETION.md` | 9118 | 54 | H | `01135622e5b94c8378f91b72e8fd4c996807a932948d3dcebb3e74ce89cb50da` |
| `AVIS-CAPTURE-DEEP-REVIEW.md` | 8927 | 54 | H | `52f95a3806195d0f94c735f0095009ccdf9c8e177b68b3d11910fe1ecd24ce61` |
| `AVIS-CAPTURE-LIFECYCLE-REVIEW.md` | 13461 | 98 | H | `e6f042c34b94c5059b3f39d7091e72982eb4b28fa6c5df06244c3d541c1fb030` |
| `AVIS-CAPTURE-METADATA-SCOPE.md` | 9409 | 56 | H | `9b395e60f4291dba3326f68ba3cac5dbb07e86cf405ea54bdcf4c901d88bd36a` |
| `AVIS-CAPTURE-OPERATION-REVIEW.md` | 8594 | 56 | H | `0d00334810e8e288eb3ae308448e6359fc8a1602f8cbf74247065caca7cf1631` |
| `AVIS-CAPTURE-RESPONSE-REVIEW.md` | 8852 | 58 | H | `0c6021f336d8d0c3c7b592dbb6e80ff0daec1cc20ec464e2b92a881de7a38ebd` |
| `AVIS-CAPTURE-REVALIDATION.md` | 8132 | 46 | H | `f99c8e3367992b66c979b300d4a0640432b36af88f9b184c3f44412139a0aeac` |
| `DEEP-AUDIT-2026-12-04.md` | 15262 | 90 | H | `05895a34ad738ab629e70b0c18b07bb11357562a231efc676fbfe523211ef07b` |
| `MIGRATION.md` | 3497 | 27 | D | `08489b36b88ab9d35ca9498f7fe7a2ee1244b977f3ad5dc7ad57062725bb1150` |
| `README-EXTENSION.md` | 8855 | 62 | D | `03bbc3961df56ff4e6278b03259394672b5714b7a96192e1d90b03ff464b8495` |
| `README.md` | 23202 | 128 | D | `7fdce80f3c0082c9854eddc5a1f7abadf7961f9e22d2e3e75142842643cf6ea6` |
| `REPO-AUDIT-CURRENT.md` | 28204 | 117 | H | `04c0782ee21c71ecd9e9551b3af25b3cdd92ccb6909baba8579d367792b03ac5` |
| `REPO-AUDIT.md` | 30889 | 109 | H | `4138d5c8785c3e74b1075bc475b34e91585a269baaaa1fc2b7f2c05e04a7c7d9` |
| `REPOSITORY-AUDIT-2026-12-05.md` | 9613 | 145 | H | `cbc763919f739b8377f0e15f8112393add5c00d7c3cb080b43d7edc6ccce0a25` |
| `REPOSITORY-AUDIT-FULL-2026-12-05.md` | 21819 | 150 | H | `6451b2dd9c7b95ff8c918f99e053092191da7a44505a8f4a45eb07d17cbab14e` |
| `REPOSITORY-AUDIT-INVENTORY-2026-12-05.md` | 29276 | 175 | H | `75d60037536dcf96243f2c409167e4f0aeea28f1ab50d83cf173848f07dd3d3f` |
| `REPOSITORY-AUDIT-RECHECK-2026-12-05.md` | 23023 | 170 | H | `7524f797ead8ea8512c0011ca0adb757180fe904829ee3a6afb5c7ca3b349803` |
| `REPOSITORY-AUDIT-RECHECK-INVENTORY-2026-12-05.md` | 26727 | 178 | H | `0fa71ea523b9084e50751ab7e734e350c9a5af0554864572f7850427a35d01d9` |
| `biome.json` | 1455 | 54 | S | `f8fb19de2a0e2384c9713004e5a4d5018e4285643aa40275b5479515ce05ad81` |
| `package-lock.json` | 111649 | 3326 | L | `e507ed40846502f072c31f9cd11bdeed023fab2a03b299b9d82329f59f0fc3a9` |
| `package.json` | 1469 | 44 | S | `8737af83807f97c38cb7973a4e4da0e97b4377d5f9f89f81bd57462f0a86825e` |
| `releases/README.md` | 10629 | 47 | D | `30b9b910a54801f9223594d4a52d08d5002cdf86715a8efaca43d9491d384cdc` |
| `releases/SHA256SUMS.txt` | 3109 | 30 | C | `98b7974e4f7a868e2a68269369afc12fb3bbc5ac35954d97fe268aa3d29d5feb` |
| `releases/avis-assistant-2.1.1-chrome-mv3.zip` | 177972 | — | B | `d14f7e619f7f4455ca6731ba4882e00fc05ea51ed80cde8e9c8cfe8dfb2d3874` |
| `releases/avis-assistant-2.1.1-firefox-mv2.zip` | 178035 | — | B | `8d9d7bad8a1c308635fcc0bd142570ff23839c36b51f5dfd82f61ba2f06d94e9` |
| `releases/avis-assistant-2.1.2-chrome-mv3.zip` | 178633 | — | B | `05b8197a2de0b1f165666a5a3a2972747e1d399ac945e502c416ce923dedba89` |
| `releases/avis-assistant-2.1.2-firefox-mv2.zip` | 178696 | — | B | `7ad6687c1f36519df406c114520ae69ca2586969a69cab8e1010f1bcf49fd482` |
| `releases/avis-assistant-2.2.0-chrome-mv3.zip` | 179077 | — | B | `614fab8fbd603d4f4efa57369d7dc974f3cb517e70d31e78897bd53aef219fc3` |
| `releases/avis-assistant-2.2.0-firefox-mv2.zip` | 179140 | — | B | `6f5b1dc2c655be7d4d50d273f3f6299460647c19ddc55c940c84fe44a351bfef` |
| `releases/avis-assistant-2.2.1-chrome-mv3.zip` | 179711 | — | B | `26a5985af945e3d18d976e905ef979f7cf5c5da5db6013ea3411ed645a0b9078` |
| `releases/avis-assistant-2.2.1-firefox-mv2.zip` | 179774 | — | B | `714bf9d4f4a8c38efe70306fa27f8b40826f594fe37f6dbaaabbb80e93f51171` |
| `releases/avis-assistant-2.2.10-chrome-mv3.zip` | 183629 | — | B | `cbc42be4e0f3a5ce44a5aefe473dace6f59d918ace4ded711f383c4132bbfa89` |
| `releases/avis-assistant-2.2.10-firefox-mv2.zip` | 183691 | — | B | `4b3de9db941208a55a7d29d00a6718668fcc5752b63fc341597dc7cf678b5adf` |
| `releases/avis-assistant-2.2.11-chrome-mv3.zip` | 183641 | — | B | `d0ac1fc0aefa40da5bd24f72eebe83adfc2ce0df264d53f09e648340062f5de8` |
| `releases/avis-assistant-2.2.11-firefox-mv2.zip` | 183704 | — | B | `b862d8f88d7e514d76bb8ae2338ffe52bd374e61fc06f4c4f97e788427ee9242` |
| `releases/avis-assistant-2.2.12-chrome-mv3.zip` | 183630 | — | B | `a0be69580ff43b3e78b2490e612462dabec3ed257aa97bd12a20dabd424c062f` |
| `releases/avis-assistant-2.2.12-firefox-mv2.zip` | 183693 | — | B | `f648cf8ff9d4e8a98b10bdf7ad00835d87cd3a8fc273a5e9699dd8eef76a233b` |
| `releases/avis-assistant-2.2.2-chrome-mv3.zip` | 180117 | — | B | `84bc9c5d96dc11d9b97db2e796034cb7ca1e6c1d56406e5bb0325d7ab760ad9b` |
| `releases/avis-assistant-2.2.2-firefox-mv2.zip` | 180178 | — | B | `d03492663fd743c908baf25289915145b788a642c8a3e7c940bea7e095b175f8` |
| `releases/avis-assistant-2.2.3-chrome-mv3.zip` | 180587 | — | B | `0c5107337810e6b79465238a7d59f0da98b444c75f0ae1eff7bd8ffd10c9f2d9` |
| `releases/avis-assistant-2.2.3-firefox-mv2.zip` | 180650 | — | B | `208d3cb1c8c3ca80489ca902744cec7ce116a2280747fa10b6781ae5513a7972` |
| `releases/avis-assistant-2.2.4-chrome-mv3.zip` | 181274 | — | B | `7850d959ab0725ac6f075f1b1ad573830c8ca355785cef7f19010808a9575ba0` |
| `releases/avis-assistant-2.2.4-firefox-mv2.zip` | 181337 | — | B | `9ce1878e1ac2158b7ab8e748e3587a27cbee339de2e8b525728a7f006131e6d6` |
| `releases/avis-assistant-2.2.5-chrome-mv3.zip` | 181813 | — | B | `6551fcf1a25aeb82fa868c31223e7f913773f41b4dc530725e36f36176ff010f` |
| `releases/avis-assistant-2.2.5-firefox-mv2.zip` | 181876 | — | B | `0fb540aae3284858426e4f442eb6820d30ebd358ca1eae06401ddb5e6399bde3` |
| `releases/avis-assistant-2.2.6-chrome-mv3.zip` | 181887 | — | B | `3fe2961bd391098d200ca0bf6f199560ee4b89c293786b797cfe848dbaccb1e0` |
| `releases/avis-assistant-2.2.6-firefox-mv2.zip` | 181949 | — | B | `40af87dadaf7f3395fe289f3c95cf4fca3a0b4b1dacec0e3d58938de67025841` |
| `releases/avis-assistant-2.2.7-chrome-mv3.zip` | 182050 | — | B | `be802d5cd54f0af317e4e24bcd2a5681dab64a220ddd1ecb72af7531be8b5762` |
| `releases/avis-assistant-2.2.7-firefox-mv2.zip` | 182112 | — | B | `a6d4303ba6ad4ad338b248c49f1cad724e0ca4bb5d92155ba091a6b6f5c6a127` |
| `releases/avis-assistant-2.2.8-chrome-mv3.zip` | 182929 | — | B | `f621ab5cfca888b5de73b09136fba9eafd9acd248ad1d38a5d2fd7ce87fc4814` |
| `releases/avis-assistant-2.2.8-firefox-mv2.zip` | 182992 | — | B | `c0e03be4193a6a547c2269841aafbd0fd65254858d37d56b89c9ce6d3d6a6046` |
| `releases/avis-assistant-2.2.9-chrome-mv3.zip` | 183531 | — | B | `d326b3756a40537de126e4fceb9427828d64d193925192f4ce85f4b8a475d4a3` |
| `releases/avis-assistant-2.2.9-firefox-mv2.zip` | 183593 | — | B | `b3fdfbab70dec6d04b5c74940e3572840e21778a891f3d742895bd34d7a8295e` |
| `scripts/audit-upstream.ts` | 6443 | 213 | S | `8f86cfdedae80985a443b1cd96e3dcbe0b417754e3c757c84469971623ce2063` |
| `scripts/browser-audit-regressions.ts` | 67168 | 2060 | S | `3cab0a8d42370e2e5918aad80aa04961233fd0906d18f03ff42e4beab2742a15` |
| `scripts/browser-dashboard.ts` | 18266 | 528 | S | `359945e1adfb3da984fa0830c8dee77c15ab53b518e10f0ff549cc59fb3b724a` |
| `scripts/browser-smoke.ts` | 23922 | 682 | S | `a75cce5583e5917db46e436780ef8fd968d149a5c21a1637272bb363a31ace7e` |
| `src/background/download-tracker.ts` | 7363 | 223 | S | `d82737c34bc91245be97eb8c33da0f5d77d054c08574695cc8e97de5c4f6097d` |
| `src/background/portal-controller.ts` | 6977 | 245 | S | `15f1f66dfd2d6afdca654427c9eea75cdde2a9da5dda7d325a97b423225d0cfa` |
| `src/background/settings-repository.ts` | 704 | 23 | S | `a9e7c1e6154c79a48253e28a2a027dd908f352f99b93231d3add36e78dff3e34` |
| `src/entrypoints/background.ts` | 4251 | 141 | S | `82cd8e4ce9da4cf56c747d4c73ec30c71a7d23179cc4af32b5898e133f25c4b3` |
| `src/entrypoints/console.ts` | 174025 | 4701 | S | `775552fa6a46ba872ef5f8477a40f2f7e83e1e60eff54fbb3705f1e3b60732db` |
| `src/entrypoints/dashboard/App.tsx` | 14921 | 458 | S | `689ac1017711aff35a76ea3fe025ba31610e5e15c4de26be8195296c3ea37698` |
| `src/entrypoints/dashboard/index.html` | 347 | 13 | S | `6489c16904632a3a96cd2863e45df550d4f2dcbeb6139ff7a70460cd411a16bf` |
| `src/entrypoints/dashboard/main.tsx` | 345 | 13 | S | `c7d03de1fd28c4338e8d3619f4dcaba3c8990b4cda19040b59dfee14a5012736` |
| `src/entrypoints/dashboard/style.css` | 8031 | 480 | S | `50c1e4ca60177fa4feeba9a27380c7048cfebf80181b4e8ec442bc442589c5bf` |
| `src/entrypoints/download-bridge.ts` | 1346 | 39 | S | `79a09f27a78a8191150f318f7c61e193f3b770c73a86a15beef96ab72f195cf0` |
| `src/entrypoints/popup/index.html` | 2799 | 56 | S | `496e8b3f2153313fdd2a43397c92877f9adb17e38101423d3fc717e99e8f21fe` |
| `src/entrypoints/popup/main.ts` | 7298 | 239 | S | `39ea9add045928510947c27d2ef31ee13b36f066b6d86437facd2cab95973531` |
| `src/entrypoints/popup/style.css` | 2468 | 35 | S | `ff41f94ef671cb8e6fdb6b1c8f71a1223bf0d3c9f33dea691f897abe7e00a3bf` |
| `src/entrypoints/tasktype-badges.ts` | 11256 | 317 | S | `3657ca7151ac384b6548a22b52737119c7cb7d45433a052feef0a776e01670b9` |
| `src/features/task-processing/engine-types.ts` | 11217 | 461 | S | `08296ac6425cc4185ac5547f1ea406ae18bbc50acc4a5fbf0e9e2c4a68243356` |
| `src/features/task-processing/settings.ts` | 1890 | 67 | S | `87c3da2801e9e3d0f344432959949d8f412d0347d5c667704ae9c990d01294e4` |
| `src/shared/extension-window.d.ts` | 1149 | 38 | S | `a75f729f13cdaadaa19fabf12bb6f9c2946624e338a2dc97b5f0a363d228dabd` |
| `src/shared/messaging.ts` | 674 | 20 | S | `c4df117a3df60af6e2c674c2a55576f535e5791f768480f0f5251dbab0fa8fca` |
| `src/shared/portal.ts` | 484 | 22 | S | `403fd38a129ab69b236de4476336fbee117c70a8c6dfb082a6ad027c1b176de2` |
| `src/shared/protocol.ts` | 2579 | 103 | S | `51c377d82ad6b27c72026827e524b91716080bb65f7863d8d7e46df4a054d5ab` |
| `src/shared/run-presentation.ts` | 1102 | 26 | S | `839f9510d4b792bae22fec958dbc5144dea4a73587f031ee95fc3f694876b8f6` |
| `src/shared/settings.test.ts` | 1984 | 77 | S | `e738ed359971321bee628ecdec506e9914cfb5e01a15d230c7e3e3308d366ab5` |
| `temp.json` | 1 | 1 | E | `01ba4719c80b6fe911b091a7c05124b64eeece964e09c058ef8f9805daca546b` |
| `tests/audit-regressions.test.ts` | 14376 | 435 | S | `27ebc86445c04fdafcf33e1bb34612a366ef54808d663ecc20c1a47f57d5b7f1` |
| `tests/background.test.ts` | 6518 | 187 | S | `e9f5f3a172fe26940c4dd487f2cd3ef3ddd39e5d0b3d2976f62bfdd2c160f296` |
| `tests/badge-parity.test.ts` | 6294 | 193 | S | `b92484f6d373db157d26d4c6b4367460d1cf32acfbfea3666ee365dcd0eb3213` |
| `tests/badge-regressions.test.ts` | 3521 | 106 | S | `c5428ffc4a017703a5db93be8e1993e00ce377ed7947c59ece9e162c8bd5bacd` |
| `tests/capture-completion.test.ts` | 9199 | 271 | S | `b66001c6d2e5e1d031fbbb25f7096da9e0957700f9e27daf686e93e309059942` |
| `tests/capture-consistency.test.ts` | 11887 | 344 | S | `0b30789ccd55985a8ef7904c719efa8bc18ca7aff4c7a243ee9509654464ed6f` |
| `tests/capture-contracts.test.ts` | 12403 | 374 | S | `c35cb077216fc65769df240762716a3a5fd87541e6dd9bf5a587c2459b5d2b84` |
| `tests/capture-download-safety.test.ts` | 13248 | 401 | S | `29f9d41da068a71b2ec9c20d56d79309a3b4ffce1b981f06d1418cad4844c85c` |
| `tests/capture-edge-cases.test.ts` | 11758 | 335 | S | `3ca11b05ba211858d389f5f314acdda9641e033316fc8185db24dee4af0701d2` |
| `tests/capture-local.test.ts` | 14231 | 421 | S | `85762f41c81e070f4b102132f25bc2512933ee1412dc4d90f454b836c07fe12d` |
| `tests/capture-metadata-scope.test.ts` | 11214 | 348 | S | `d41a8904fea3e1bfbc04263298feb921c4042ca17ff8b19a2c91b7daab10d489` |
| `tests/capture-operation-boundaries.test.ts` | 12070 | 342 | S | `84f19ca222c72fe4d2080db1c7872f9ca20cce495ff0264d2b24b6d7a7593b83` |
| `tests/capture-portal-lifecycle.test.ts` | 16060 | 456 | S | `75829ac0d0e03c05e0f0bbdb42a097e2332c94b9201d0043ed6376212630268c` |
| `tests/capture-response-boundaries.test.ts` | 10779 | 322 | S | `dc8e03e42b903ac129792f661e0bb3795cb689f2c8f7af74a3b5a57a5ec95578` |
| `tests/capture-revalidation.test.ts` | 12285 | 353 | S | `4b3808a7873e6cdedb8fe3f4cf7564c34f813738c8f92f90179b3d8ed60a3769` |
| `tests/capture-task-availability.test.ts` | 15440 | 444 | S | `d3f12ba3f57f29175507dca58bc07c347a9713cb3dfc3e5b81ace5657270c047` |
| `tests/continuous-audit-regressions.test.ts` | 6586 | 186 | S | `b55c8c3ae47b5663bb781c1abf63e18bf7fad618fab8f0f9ac8cc5ef317f12c8` |
| `tests/current-audit-regressions.test.ts` | 21803 | 614 | S | `c3fa18a4607ef48a2e71fd578287d3d0074097c782577c550bd9a5e531ff58a1` |
| `tests/dashboard-regressions.test.tsx` | 11615 | 327 | S | `49c6805434364c8efb0bc3ca9a1787b1b2cf6c7002961cdcc726ccbac18b04e5` |
| `tests/download-tracker.test.ts` | 7509 | 203 | S | `79b9262b0b4dc04cc2f1eb922740be2832dbbd04f7e32b4d85ae1ea2ac8e1960` |
| `tests/engine-parity.test.ts` | 25359 | 782 | S | `ee1794b0ff97e18ecfea20953d4acfa21f995b9c43e6aeaa6f16436a04567bbc` |
| `tests/fixtures/upstream/README-EXTENSION.md` | 2666 | 33 | F | `5c78db25d165058880888dbf0b7a86adb8bad0c7291810db32bd9025c5412fb3` |
| `tests/fixtures/upstream/console.js.txt` | 84388 | 2457 | F | `17786591fa7624b17e53323914e10790bc29839262e85953eeaaeb209bdffa53` |
| `tests/fixtures/upstream/manifest.json` | 391 | 11 | F | `bb4b1de18a3bacff3ebc31b910b2a3a59c661d4be3ab358385f2855717189c25` |
| `tests/fixtures/upstream/popup.css` | 2359 | 33 | F | `77a842fee0c56d60ee0d6a4dcfb50905b7448510a5247d08cf7a7baa37e7c067` |
| `tests/fixtures/upstream/popup.html` | 2595 | 55 | F | `af5d733a365a30e8f397a5cee8f00cea0cf02311b784868ab5fc373b135b37fc` |
| `tests/fixtures/upstream/popup.js.txt` | 6978 | 215 | F | `686a80857d93d52345126ecc3d68fb362025d9e1cd80f058528b9d669a106383` |
| `tests/fixtures/upstream/source.json` | 2353 | 71 | F | `b6323753a462b2c5d41b7d1c44404a28ddce0bcb2b4b93f692b8a5d66a05312b` |
| `tests/fixtures/upstream/tasktype-badges.js.txt` | 5031 | 123 | F | `43c2c9426e3bfc96bb0db26b53b5d8db6b4574072b70d17ffd2621310750b83b` |
| `tests/fixtures/upstream/temp.json` | 1 | 1 | F | `01ba4719c80b6fe911b091a7c05124b64eeece964e09c058ef8f9805daca546b` |
| `tests/helpers/archive.ts` | 9532 | 289 | S | `e67c09fadecd203affe455a7c9435987886bc8e3733b23ba6b771745d8aedbc9` |
| `tests/helpers/badge-harness.ts` | 5566 | 176 | S | `dc799be6feda4c99bc810b1cc84be0785a62b0c91c2ff89201b04a72aefd5dae` |
| `tests/helpers/engine-harness.ts` | 23968 | 751 | S | `b743ab42e20957afee3729b291a37da1a68f3bed52afe3a3a43a207361d8c64c` |
| `tests/helpers/popup-harness.ts` | 9206 | 274 | S | `1921655e130d0033a9f1a265cdf4393a4bf3f57c1106c4cb8b5a1458b7606ded` |
| `tests/helpers/source.ts` | 4741 | 152 | S | `b1da674e3d7a611094c3a5a59cde84cad5f33d379eb37bd5407bf00063930902` |
| `tests/integrity-adversarial.test.ts` | 7909 | 263 | S | `fb4effa9fd73193834aa1be3c5db6e5fbf9bfa437ba5be22f8c43b575ba77abc` |
| `tests/popup-parity.test.ts` | 10227 | 306 | S | `8bdc082daa723fd010505b46ad051974d09ffb3fb7f42c800cd569d02115f8bc` |
| `tests/portal-controller.test.ts` | 8185 | 240 | S | `0fe863de1da7c3d83a95a17417972786ad067ca96452c4ce9ffd5de20b0dc3c7` |
| `tests/runtime-download-regressions.test.ts` | 6378 | 196 | S | `fe698a91c0b60a09d7d9efc1f85146b8535668b3eaefc308d5b8b57da5893146` |
| `tests/source-parity.test.ts` | 2026 | 54 | S | `3ba496c500cfcc8a162d79db2531b1e112ea047a3b95eab6dd75172ba076637a` |
| `tests/upstream-provenance.test.ts` | 2677 | 87 | S | `9db9a6c62a4956e3e03bf684724f3a61fa6c3cd1cab354a616c52ae753cf3563` |
| `tsconfig.json` | 626 | 22 | S | `6a1dc63eafc81a8f6adf898f8b4b9acb0272f11c4d08ef265f8b2ada399a2736` |
| `vitest.config.ts` | 626 | 21 | S | `a6c7a33be0c3c933e23d534cafec3e7ff6232dc8cf63367c3b48476d2e002b65` |
| `wxt.config.ts` | 845 | 28 | S | `ad7ee5e083cf7db8440d573e1e85b018524b34b5e8e68f6b73d3e6ed3dc74400` |

## Bu auditin əlavə etdiyi fayllar

| Yol | Status |
|---|---|
| `REPOSITORY-AUDIT-VERIFIED-2026-12-06.md` | Yeni audit hesabatı; diff, rəqəmlər, keçidlər və secret scan ilə yoxlanır. |
| `REPOSITORY-AUDIT-VERIFIED-INVENTORY-2026-12-06.md` | Bu inventar; başlanğıc siyahı və SHA-256 hesablamaları ilə yoxlanır. |

Yekun tracked say: **133**. Bu iki sənəd başlanğıc inventarının xaricindədir;
öz məzmununa hash daxil etmə dövrü yaratmamaq üçün öz SHA-256-ları burada
yazılmır. Git commit ağacı onların dəqiq versiyasını müəyyən edir.
