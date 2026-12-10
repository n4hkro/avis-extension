# AVIS/KARG Attachment Assistant 2.2.23

**2.2.23** gecikən oxunma təsdiqini cari bildiriş daxilində gözləyir: əvvəlki 8 status yoxlaması əvəzinə 30 saniyəlik yoxlama büdcəsi və ən çox 46 cəhd tətbiq edilir. Təsdiq gələn kimi növbəti bildiriş başlayır; əlavə sabit 30 saniyə gözlənilmir. Cari HTTP sorğusunun ayrıca timeout-u qüvvədədir. Müddət bitdikdə həmin bildiriş xətalı nəticə ilə tamamlanır və növbə davam edir. Oxunma PUT/POST-u təkrar göndərilmir.

**2.2.22** portal stop sorğularında sənəd/run identikliyini və runtime mesaj cavablarını sərtləşdirir; download bridge malformed cavabları endirmə kimi qəbul etmir. Əvvəlki attachment format və sessiya təhlükəsizliyi yoxlamaları qorunur. [Yeni audit, yoxlamalar və məhdudiyyətlər](ATTACHMENT-REAUDIT-2.2.22.md).

**2.2.19-dan etibarən yalnız Chrome MV3 build və paketi hazırlanır.** Firefox build/paketləməsi dayandırılıb; köhnə hesabat və ZIP-lər tarixi sübutdur. Birbaşa WXT vasitəsilə başqa brauzer/manifest hədəfi də bloklanır.

**2.2.20** əlavə təsvirli JSON xəta cavablarını və sətirlərə/HTML bloklarına bölünmüş server xətalarını sənəddən ayırır; açıq sessiya itkisi bütün növbəni dayandırır. Word HTML düzgün HTML kimi yoxlanır, gec yerləşən Office/XHTML namespace-ləri tam mətn daxilində tanınır. Fayl baytları dəyişdirilmir. [Müstəqil audit, sınaqlar və məhdudiyyətlər](ATTACHMENT-REAUDIT-2.2.20.md).

**2.2.19** mətnlə başlayan HTML xəta fraqmentlərini, JSON string və iç-içə xəta massivlərini, xüsusi HTML elementlərindəki sessiya rəddini əlavə yoxlayır. BOM-suz UTF-16 baytları yanlış charset başlığı altında da tanınır; orijinal sənəd baytları saxlanır. [Müstəqil audit və məhdudiyyətlər](ATTACHMENT-REAUDIT-2.2.19.md).

**2.2.18** yanlış JSON MIME/kodlaması və HTTP 5xx altında gizlənən açıq sessiya xətalarında bütün emalı dayandırır. Üslub/meta elementləri HTML xəta mətnini gizlətmir; XML sənədindəki adi `title`/`form` sahələri giriş səhifəsi sayılmır. JSON xəta massivindəki mətn və XML `ExpiredToken` kodu nəzərə alınır. Şəkildəki ExamineDoc HTML qoşması daxil olmaqla iki arxivin orijinal faylları yenidən yoxlanıb. [Düzəlişlər, sınaqlar, paketlər və sərhədlər](ATTACHMENT-REAUDIT-2.2.18.md).

**2.2.17** iç-içə JSON xəta cavablarını və başlıqsız HTML xəta səhifələrini sənəddən ayırır; açıq XML/mətn/JSON sessiya xətaları, o cümlədən HTTP 403 daxilində `invalid_token`, bütün növbəni dayandırır. Adi icazə və fayl xətalarından sonra növbəti bildiriş işlənir. ANSI RTF/Word baytları dəyişmədən saxlanır, yarımçıq RTF qrupları və səhv binary uzunluqlar rədd edilir. [Müstəqil yoxlama, sınaqlar və sərhədlər](ATTACHMENT-REAUDIT-2.2.17.md).

**2.2.16** sadə mətn və namespace-li XML/SOAP xəta cavablarını, korlanmış mətn kodlamasını, natamam binar faylları və uyğunsuz Office paketlərini əlavə yoxlayır. Endirmənin son adı/ölçüsü brauzerdən təsdiqlənir; Stop və sessiya itkisi aktiv endirməni də ləğv edir. Mövcud qoşma, CRC/digest/imza və server oxunma yoxlamaları qorunub. [Müstəqil təhlil, sınaqlar və məhdudiyyətlər](ATTACHMENT-REAUDIT-2.2.16.md).

**2.2.15** server xəta/giriş cavablarının sənəd kimi qəbul edilməsini, natamam PDF və uyğunsuz Office/şəkil/arxiv formatlarını əlavə yoxlayır. İlişmiş cavab zamanı Stop və sessiya itkisi gözləməni kəsir. İki arxivdəki 16 faylın raw baytları, SHA-256 və Chromium-da disk nüsxələri ayrıca yoxlanıb. [Tapıntılar, sınaqlar və məhdudiyyətlər](ATTACHMENT-REAUDIT-2.2.15.md).

AVIS tapşırıqlar səhifəsində görünən qoşmaları yoxlayan, brauzerdə endirilməsini təsdiqləyən və dəstəklənən növlər üçün serverdə oxunma statusunu idarə edən TypeScript extension.

**2.2.14** JSON sənədlərinin server xətası sayılmasını, UTF-16 və uzun giriş şərhli HTML-in tanınmamasını, “PK” ilə başlayan adi mətnin ZIP hesab olunmasını düzəldir. Metadata ilə bəyan edilmiş mətn/log, XHTML/XML və Office HTML ixracları ayrıca nəzərə alınır. `avis.zip` və `avis-examinedoc.zip` daxilindəki 16 faktiki fayl cavabı orijinal baytlarla yoxlanıb. [Format təhlili və sərhədlər](ATTACHMENT-FORMATS-REVIEW.md).

**2.2.13** `ExamineDoc` daxilindəki həqiqi `.htm` qoşmalarının `text/html` olduğuna görə rədd edilməsini düzəldir. Qoşma metadatasında HTML adı və ya MIME tipi olmalıdır; cavab başlığı təkbaşına istisna yaratmır. HTML icra edilmədən endirilir, bütün fayllar və server statusu təsdiqlənəndən sonra oxunma əməliyyatı aparılır. [Səbəb, düzəliş və yoxlamalar](EXAMINEDOC-HTML-FIX.md).

Hər bildiriş ayrıca tamamlanır: qoşmalar endirilir, oxunma təsdiqlənir, sonra növbəti bildiriş başlayır. Bir bildirişdə xəta bütün növbəni dayandırmır; həmin nəticə saxlanır və digərləri işlənir. Sessiya dəyişikliyi, HTTP 401 və istifadəçinin Stop əmri emalı bütövlükdə dayandırır. Xətalı nəticələr varsa panel **Emal xətalarla tamamlandı** göstərir.

6 dekabr 2026 tarixli əvvəlki tam yoxlama: [audit hesabatı](REPOSITORY-AUDIT-COMPLETE-2026-12-06.md) və [135 fayl üzrə yekun/133 fayl üzrə ilkin inventar](REPOSITORY-AUDIT-COMPLETE-INVENTORY-2026-12-06.md). Həmin sənədləşmə changeset-ində runtime və 2.2.12 paketləri dəyişmirdi.

**2.2.12** popup-da başlatma cavabı gözlənərkən ayarları kilidləyir və cavabdan sonra limit seçiminə uyğun açır. Başlıq altı, köməkçi və qeyd mətnlərinin kontrastı artırılıb. Üç yeni unit regression və native Chromium yoxlaması gecikmiş/uğursuz başlatmanı, parametr uyğunluğunu və popup kontrastını yoxlayır. Təkrar audit və fayl inventarı: [REPOSITORY-AUDIT-RECHECK-2026-12-05.md](REPOSITORY-AUDIT-RECHECK-2026-12-05.md).

**2.2.11** dashboard-da Save/Start cavabı gözlənərkən ayarları kilidləyir; gecikmiş cavab yeni istifadəçi girişini əvəz etmir. Müvəqqəti status xətası əlaqə bərpa ediləndə silinir və ayrıca ayar/əməliyyat xətasını örtmür. Kiçik mətnlərin kontrastı artırılıb. Native Chromium testi bu halları, klaviatura keçidlərini, 320–1440 px ekranları və mətn kontrastını yoxlayır; `npm run verify` həmin testi də işlədir. Tam audit, reproduksiyalar, yoxlamalar və sərhədlər: [REPOSITORY-AUDIT-FULL-2026-12-05.md](REPOSITORY-AUDIT-FULL-2026-12-05.md).

**2.2.10** hər fayl sorğusundan, təkrar cəhddən və diskə saxlamadan əvvəl tapşırığın aktual statusunu və kimliyini yenidən yoxlayır. Bu mərhələlərdə `IN_PROGRESS`, status xətası və ya dəyişmiş kimlik növbəni dayandırır; başqa yerdə oxunmuş tapşırıq əlavə endirmə və mutation olmadan ötürülür. Qoşma/action cavabındakı məşğul status da nəzərə alınır. Ziddiyyətli status açarları və birdən çox görünən RcTable tbody-si rədd edilir. Mənbələr, düzəlişlər və yoxlama nəticələri: [AVIS-CAPTURE-OPERATION-REVIEW.md](AVIS-CAPTURE-OPERATION-REVIEW.md).

**2.2.9** portalın `IN_PROGRESS` tapşırıqlarını ötürür və sayını paneldə göstərir. Emal zamanı oxunan aktual status məşğul vəziyyətə keçərsə yeni əməliyyat göndərilmir; qəbul edilmiş oxunmanın server təsdiqi təkrarsız gözlənilir. ORDER statusu ilə birlikdə Task Management də yenilənir. Əsas RcTable üçün bir görünən məlumat hissəsi/table/tbody tələb olunur; natamam və ya birmənalı olmayan quruluş rədd edilir, thead/tfoot widget-ləri növbəyə və taskType nişanlarına düşmür. Optional task metadatasının tipləri yoxlanır. Mənbə və sınaq xəritəsi: [AVIS-CAPTURE-AVAILABILITY-REVIEW.md](AVIS-CAPTURE-AVAILABILITY-REVIEW.md).

**2.2.8** portalın cədvəl həyat dövrünü nəzərə alır: yüklənən və ya birdən çox görünən əsas cədvəldə emal başlamır, gizli köhnə görünüşlər və header/footer sətirləri növbəyə düşmür. Təsdiqlənmiş boş cədvəl uğurlu sıfır nəticə verir. File Storage təkrar cəhdindən əvvəl aktual qoşmalar yenidən yoxlanır. Bütün GET/PUT/POST sorğuları portalın `accepts` başlığını və varsa düzgün `device-info` sahələrini ötürür; verilən `document.category` seçilmiş modulla tutuşdurulur. Mənbə, düzəliş və sınaq xəritəsi: [AVIS-CAPTURE-LIFECYCLE-REVIEW.md](AVIS-CAPTURE-LIFECYCLE-REVIEW.md).

**2.2.7** capture-dəki əsas `task-table` cədvəlini emal və taskType nişanları üçün seçir; yan panel və iç-içə cədvəllərin sətirləri növbəyə düşmür. Qoşmanın metadata `contentType` sahəsi bütün fayl adları və HTTP MIME tipi ilə birlikdə yoxlanır; MIME məlumatının dəyişməsi saxlama və oxunmanı dayandırır. Sorğu ID-si portalın Storage/Logger müqaviləsinə uyğun JSON string kimi saxlanır. Dörd original HTML snapshot-ı ayrıca lokal sınaqdan keçir. Mənbə və düzəliş xəritəsi: [AVIS-CAPTURE-METADATA-SCOPE.md](AVIS-CAPTURE-METADATA-SCOPE.md).

**2.2.6** qoşma siyahısı, action icazəsi və PUT/POST cavabında verilən tapşırıq/sənəd kimliyini də seçilmiş sətirlə tutuşdurur. Uyğunsuz qoşma saxlanmır, başqa tapşırığa aid icazə istifadə edilmir. Boş uğurlu əməliyyat cavabları dəstəklənir; dolu cavab biznes xətası olmayan JSON obyekti olmalıdır. ORDER üçün həll edilmiş `taskNumber` istifadə edilir. Mənbə və sınaq xəritəsi: [AVIS-CAPTURE-RESPONSE-REVIEW.md](AVIS-CAPTURE-RESPONSE-REVIEW.md).

**2.2.5** əsas tapşırıq sətrinin DOM/React kimliyini daxili widget açarlarından üstün tutur. Status, actions, qoşma və mutation JSON-larında təkrarlanan sahələr rədd edilir; parser böyük mətnləri iterativ yoxlayır. Binary MIME ilə gələn HTML və kiçik JSON biznes xətaları fayl kimi saxlanmır. Windows-un rezerv adları və uzun Unicode fayl adları saxlama üçün uyğunlaşdırılır; ilkin ad hesabatda qalır. Araşdırma və yoxlamalar: [AVIS-CAPTURE-COMPLETION.md](AVIS-CAPTURE-COMPLETION.md).

**2.2.4** HTTP `filename` və `filename*` adlarını birlikdə yoxlayır; dil etiketi, dırnaq daxilində nöqtəli vergül və qaçırılmış dırnaqları düzgün oxuyur. Yanlış kodlanmış/təkrarlanan HTTP adları və pozulmuş UTF-8 JSON rədd edilir. Başqa tabda qısa müddətə dəyişib geri qaytarılan giriş də emalı dayandırır; mövcud `session-id` ayrıca izlənir və sessiya xətasından sonra GET təkrarlanmır. URL yolunu dəyişdirən `.`/`..` task/sənəd identifikatorları qəbul edilmir. Mənbə və sınaq xəritəsi: [AVIS-CAPTURE-DEEP-REVIEW.md](AVIS-CAPTURE-DEEP-REVIEW.md).

**2.2.3** cədvəlin cari DOM/React açarını seçir, köhnə fiber və uşaq element açarlarının əlavə tapşırıq yaratmasının qarşısını alır. Ayrı modullardakı eyni tapşırıq nömrələri ayrıca işlənir; ziddiyyətli sətir kimlikləri emalı başlamadan dayandırır. Bütün HTTP cavablarında `Content-Length` yoxlanır, natamam əməliyyat cavabları və portal mənbələrindəki əlavə biznes xəta sahələri rədd edilir. Sessiya cavab gövdəsi oxunduqdan sonra da yoxlanır. Sübut və yoxlama xəritəsi: [AVIS-CAPTURE-REVALIDATION.md](AVIS-CAPTURE-REVALIDATION.md).

**2.2.2** qoşmaları hər fayl saxlanmazdan və növbəti fayl sorğusundan əvvəl yenidən yoxlayır. Format yoxlaması bütün metadata adlarını, Content-Disposition və MIME tipini birlikdə nəzərə alır. Natamam JSON, uyğunsuz Content-Length və ziddiyyətli ORDER oxunma bayraqları rədd edilir. Lokal replay bütün 20 tutulmuş status snapshot-ını ayrıca yoxlayır; uyğun qoşma siyahısı olan 19 axında real fayl baytları istifadə olunur.

**2.2.1** ilkin arxivlə təkrar tutuşdurmadan sonra status sorğularında keşi söndürür, hesab/sessiya dəyişəndə emalı dayandırır və hər oxunma əməliyyatından əvvəl qoşmaların dəyişmədiyini yenidən yoxlayır. HTTP 200 ilə gələn biznes xətası, HTML və pozulmuş JSON uğurlu əməliyyat sayılmır. Qəbul edilmiş oxunma əməliyyatının sonrakı təsdiqi alınmasa, hesabat bunu ayrıca saxlayır.

**2.2.0** AVİS-in `catched/catcher-AI-f2aada23` paketindəki real sorğulara və frontend mənbələrinə əsaslanır. `IntDocExamine` və `OutDocExamine` üçün ayrıca oxunma əməliyyatları, bütün sənəd növləri üçün aktual action yoxlaması, AdminDocReview `familiarized` təsdiqi və `.pdf` adlı imzalı BDOC dəstəyi əlavə edilib. Sorğu ID-ləri Webpack modul nömrəsindən asılı deyil. Mənbə və dəyişiklik xəritəsi: [AVIS-CAPTURE-ANALYSIS.md](AVIS-CAPTURE-ANALYSIS.md).

3 dekabr 2026 auditindəki 29 tapıntının düzəliş xəritəsi və yoxlama sərhədləri [AUDIT-FIXES.md](AUDIT-FIXES.md) daxilindədir. İlkin audit [REPO-AUDIT.md](REPO-AUDIT.md) faylında tarixi qeyd kimi saxlanılır.

4 dekabr 2026 tarixli 2.1.1 düzəlişləri sonrakı 25 tapıntını əhatə edir. Hər maddənin kod/test xəritəsi [AUDIT-FIXES-CURRENT.md](AUDIT-FIXES-CURRENT.md), ilkin müşahidələr [REPO-AUDIT-CURRENT.md](REPO-AUDIT-CURRENT.md) daxilindədir.

Davam edən auditin üç mərhələsi və kəsilmədən sonrakı yekun düzəlişlər [DEEP-AUDIT-2026-12-04.md](DEEP-AUDIT-2026-12-04.md) daxilindədir.

5 dekabr 2026 tarixli **2.1.2** buraxılışı böyük portal JSON cavablarının köhnə 2 MiB həddində dayanmasını və səhifənin süni endirmə kliklərindən asılılığı aradan qaldırır. Metadata cavabları 32 MiB-ə qədər məhdud stream ilə oxunur. Faylları extension-un native `downloads` API-si başladır; yalnız brauzerdə tamamlanmış endirmə uğurlu sayılır. Panel natamam endirmədə problemli faylın adını və konkret səbəbi, ölçü xətasında isə endpoint-i və tətbiq edilən həddi göstərir.

## Quraşdırma

Hazır Chrome paketi [releases/](releases/README.md) daxilindədir. Chrome ZIP-ini çıxarıb aşağıdakı **Load unpacked** addımında həmin qovluğu seçin.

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


## Emal qaydaları

- Task növləri: `AdminDocReview`, `ExamineDoc`, `IntDocExamine`, `OutDocExamine`. Naməlum növlərə API sorğusu göndərilmir.
- Task növü filtri maksimum saydan əvvəl tətbiq edilir. Limit ilk uyğun görünən sətirlərə aiddir; artıq oxunmuş sətir də limiti tutur. Limitdən sonrakı sətirlər sorğulanmır.
- `IN_PROGRESS` sətri də limiti tutur, lakin emala daxil edilmir. İlk server cavabında həmin status veriləndə də tapşırıq ötürülür; panel sayını ayrıca göstərir. Sonrakı status yoxlamasında məşğul vəziyyətə keçid həmin tapşırığı dayandırır və növbəti bildirişə keçilir.
- “Bütün uyğun bildirişlər” yalnız başlanğıcda DOM-da aşkar edilən sətirləri əhatə edir; pagination və avtomatik scroll yoxdur.
- Sabit fasilə 0.1–60 saniyədir. Hər fayl və tapşırıqdan sonra tətbiq edilir.
- Başlatma cavabı növbənin tamamlanmasını gözləmir. Popup və dashboard statusu yeniləyir; stop işləyən emalda aktivdir.
- Eyni tabda paralel start rədd edilir; yalnız qəbul edilən sorğunun parametrləri saxlanır və tətbiq edilir. Ayarlar alınmayanda Start bağlı qalır.
- Gizli/inaktiv sətirlər emala daxil edilmir; DOM və React açarları eyni sənəd sırası ilə yığılır. Portalın `data-testid="task-table"` işarəsi varsa yalnız onun əsas sətirləri götürülür; yan panel və iç-içə cədvəllər xaric edilir. Köhnə layouts üçün işarə olmayanda mövcud DOM/React aşkarlanması saxlanır. Filtrə uyğun sətir yoxdursa emal sıfır nəticə ilə tamamlanır.
- Əsas cədvəl yüklənirsə əvvəlki görünən sətirlər emal edilmir. Gizli saxlanmış başqa görünüş nəzərə alınmır; birdən çox görünən əsas cədvəl olduqda başlatma rədd edilir. Portalın `vis-table-empty` və placeholder ilə təsdiqlədiyi boş siyahı uğurlu sıfır nəticə verir; tanınmayan boş markup yenə xəta sayılır.
- Stop gözlənilən sorğunu və aktiv brauzer endirməsini ləğv edir; yeni sorğu, endirmə və oxunma əməliyyatına keçmir. Artıq tamamlanmış disk faylı silinmir və serverə çatmış əməliyyat geri alınmır. Fayl hələ diskə yazılmayıbsa və aktual qoşma siyahısını yoxlamaq mümkün deyilsə, həmin fayl saxlanmır. Gözləmələr vaxtla məhdudlaşdırılır.
- Eyni document daxilində başqa AVIS route-una keçmək işləyən emalı paneldən gizlətmir; popup yenidən açılsa da Stop əlçatandır.
- Browser download tamamlanmadan fayl uğurlu sayılmır. Ləğv edilmiş və ya bloklanmış endirmə oxunma əməliyyatına səbəb olmur.
- Zəruri server statusu alınmadıqda, qoşma siyahısı boş olduqda və ya task təsdiqlənmədikdə həmin bildiriş xətalı nəticə ilə hesabatda saxlanır; növbəti bildiriş işlənir. Boş siyahı üçün `NO_ATTACHMENTS` qaytarılır. Bütün qoşmaları tamamlanmayan bildirişə oxunma əməliyyatı göndərilmir. Göndərilmiş oxunma əməliyyatının təsdiqi alınmasa, `SERVER_READ_UNCONFIRMED` saxlanır və əməliyyat təkrarlanmır.
- AdminDocReview yalnız təsdiqlənmiş `MAIN_SIGN` endirməsindən, server `downloaded=true` təsdiqindən və aktual `reviewComplete=true` cavabından sonra complete göndərir. Oxunma ayrıca review DTO-sunda `familiarized=true`/`isRead=true`, yaxud metadata-da `READ` statusu və ya `READ`/`ADMIN_DOC_REVIEW_READ` son əməliyyatı ilə təsdiqlənir.
- AdminDocReview başqa tərəfdən artıq oxunubsa mutasiya təkrarlanmır. Action yalnız complete-dən əvvəl alınır; sonrakı təsdiq poll-u actions resursunu sorğulamır.
- ExamineDoc və OutDocExamine üçün aktual `examine=true`, IntDocExamine üçün `read=true` tələb olunur. Bütün qoşmaların brauzerdə endirilməsi və serverdə `downloaded=true` təsdiqindən sonra hər növ öz `markAsRead` endpoint-inə `{comment:""}` göndərir və həmin növün statusunda `isRead=true` gözləyir. OutDocExamine-in `isDownloaded` sahəsi normallaşdırılır.
- Status cavabında verilən task növü/nömrəsi və sənəd nömrəsi seçilmiş sətirlə uyğun gəlməlidir. File Storage sorğusunda yalnız `fileId` istifadə edilir; qoşma qeydinin ayrıca `id` sahəsi onu əvəz etmir.
- Hər fayl saxlanmazdan, növbəti fayl sorğusundan və oxunma əməliyyatından, ORDER üçün həm də `downloaded` PUT-undan əvvəl qoşma siyahısı yenidən alınır. Fayl əlavə/silinibsə və ya `fileId`, hash, `name`/`fileName`, `contentType`, əsas qoşma və məxfilik məlumatı dəyişibsə həmin bildiriş `ATTACHMENTS_CHANGED` ilə dayanır. Siyahının yoxlanması uğursuz olsa da həmin bildirişin sonrakı əməliyyatları aparılmır; növbəti bildiriş işlənir. Sıra dəyişikliyi və eyni sətrin təkrarı qəbul edilir. `fileHash` yalnız versiyaları tutuşdurmaq üçündür; alqoritmi təxmin edilmir.
- HTTP/şəbəkə xətasından sonra File Storage GET-i təkrarlanarsa qoşma siyahısı əvvəlcə yenidən yoxlanır. Məxfilik, versiya və ya siyahı dəyişibsə, yaxud aktual siyahı alınmırsa faylın ikinci sorğusu göndərilmir. PUT/POST əməliyyatları təkrarlanmır.
- Sorğulardakı `accepts: application/json` adi `Accept` başlığından ayrıdır və fayl sorğularında da saxlanır. Portalın optional `device-info` məlumatındakı IP/MAC/userName sahələri varsa müvafiq `X-Enc-Client-*` başlıqları təzə dəyərlərlə ötürülür; başqa extension storage-na və hesabatlara köçürülmür. Yanlış JSON, sahə tipi və HTTP başlığı cari bildiriş üçün sorğu göndərilməsinə mane olur. Cavabda `document.category` verilirsə seçilmiş növlə uyğun olmalıdır: ORDER, INCOMING, INTERNAL və OUTGOING.
- Sorğular `no-store` ilə göndərilir və redirect qəbul etmir. Eyni istifadəçi/sessiya üçün token yenilənməsi işləyir; istifadəçi dəyişməsi, yeni giriş və logout zamanı növbəti əməliyyat bloklanır. Mövcud `session-id` başlanğıc dəyərinə bağlanır; başqa tabın giriş/sessiya/clear storage hadisəsi token sonradan geri qaytarılsa da həmin run-u dayandırır. Sessiya xətası alan GET təkrarlanmır. Tokenlər və sessiya dəyərləri hesabata yazılmır.

## Fayl yoxlamalarının sərhədləri

Portal JSON cavabları ayrıca 32 MiB həddi ilə oxunur; bu hədd həm `Content-Length`, həm də faktiki stream üzrə yoxlanılır. İmza XML-i üçün 2 MiB həddi ayrıca qüvvədədir.

JSON gövdələri UTF-8 üzrə sərt decode olunur: pozulmuş baytlar əvəzedici simvolla dəyişdirilmir, cavab rədd edilir. Bu qayda status, actions, qoşma siyahısı və mutation cavablarının hamısına aiddir.

Portalın idarəetmə JSON cavablarında təkrarlanan sahə, o cümlədən Unicode escape ilə eyni ada çevrilən açar qəbul edilmir. Müstəqil qoşma metadatasının bəyan etdiyi JSON sənədi isə məlumatdır: sintaksisi 32 MiB həddində yoxlanır, `error` kimi adi sahələri və təkrarlanan açarları sənəddə saxlanır. Portal xəta kodu, HTTP problem envelope-u və tanınan server xəta cavabı isə metadata-dan asılı olmayaraq rədd edilir. HTTP MIME və Content-Disposition təkbaşına JSON/HTML istisnası yaratmır; gözlənilməyən xəta cavabları rədd edilir. `application/problem+json` ayrıca həmin metadata MIME-ni tələb edir.

Strukturlaşdırılmış mətn/HTML/XML üçün 32 MiB yoxlama həddi tətbiq olunur. XML sintaksisi, PDF başlığı/EOF/startxref ünvanı, Office/ODF paketlərinin ZIP bütövlüyü və əsas şəkil/RAR imzaları yoxlanır; bunlar universal format validatoru deyil. HTML üçün UTF-8/UTF-16, charset, uzun başlanğıc şərhləri və fraqmentlər dəstəklənir. Mətn/log qoşmalarında HTML/JSON nümunələri sənəd məzmunu kimi saxlanır; HTTP xəta MIME-si bu istisnadan istifadə etmir. Adi XML-də `header`/`body`/`table` kimi elementlər HTML ilə qarışdırılmır; HTML HTTP tipi ilə gələn XML-də XHTML namespace-i, `.doc`/`.xls` HTML ixracında Microsoft Office namespace-i tələb olunur. PDF/ZIP/BDOC ilə ziddiyyətli məlumatlar qəbul edilmir. HTML hesabatda `valid: null` göstərir; bu, tam məzmun və ya autentiklik təsdiqi deyil. Fayllar açılmadan və icra edilmədən orijinal baytlarla saxlanır. Saxlama üçün generic binary Blob istifadə edilir ki, Chrome serverin HTML MIME-si əsasında `.xls` adını `.htm` ilə əvəz etməsin; hesabatda orijinal server MIME-si qalır. Saxlama adları UTF-8 üzrə 240 bayta qədər qısaldılır; Windows-un rezerv adlarına `_` prefiksi əlavə olunur və tam ilkin ad hesabatda qalır.

Status, action və qoşma JSON-ları üçün bütöv HTTP 200 tələb olunur; `Content-Range` rədd edilir. HTTP sıxılmamış faylda verilmiş `Content-Length` faktiki bayt sayı ilə uyğun gəlməlidir. Gzip/Brotli ilə gələn cavabda sıxılmış uzunluq açılmış baytlarla müqayisə edilmir; faktiki açılmış stream həddi qüvvədədir. ORDER `familiarized` və `isRead` birlikdə verilirsə, onların ziddiyyətli olması təsdiq sayılmır.

Format yoxlaması eyni `fileId` üçün bütün metadata `name`/`fileName` və `contentType` dəyərlərini, HTTP `Content-Disposition` adlarını və HTTP MIME tipini nəzərə alır. `.bin` adı digər mənbədəki PDF və ya imzalı konteyner tələbini aradan qaldırmır. Format hint-i yoxdursa, PDF baytları da tanınır.

`Content-Disposition` daxilində həm adi `filename`, həm də genişləndirilmiş `filename*` format yoxlamasına daxildir. Metadata adı olmadıqda saxlanacaq ad üçün `filename*` əsasdır. UTF-8 və ISO-8859-1 kodlanması, dil etiketi və dırnaq daxilində ayırıcılar dəstəklənir; təkrarlanan filename parametri, yanlış bayt/kodlanma və başqa charset faylı endirmədən dayandırır.

250 MiB fayl limiti `Content-Length` və faktiki oxunan stream üzrə tətbiq edilir. File Storage-dan bütöv HTTP 200 cavabı tələb olunur; 206 və Content-Range cavabları rədd edilir. ZIP üçün sıxılmış və cəmi açılmış məlumat həddi 100 MiB-dir; həddi keçən ZIP unverified kimi buraxılmır. Entry sayı 10000-dən artıq olmamalıdır. CRC32, local/central header, data descriptor, entry disk və overlap sahələri yoxlanılır. UTF-8 flag-i, CP437 və CRC ilə uyğun Unicode Path extra field-i nəzərə alınır.

ZIP-də həm ilkin, həm Unicode fayl yolu yoxlanır; mütləq yollar, `.`/`..`, boş yol hissələri, backslash, idarəetmə simvolları və təkrarlanan adlar rədd edilir. Unicode alias-ı fayl/qovluq növünü və rezerv metadata adını dəyişə bilməz. Qovluq entry-si məlumat daşıya bilməz; `META-INF/signature-.../` daxilindəki fayllar imza metadata-sı sayılmır və payload kimi yoxlanılır. İmza XML-i 2 MiB, 20000 element və 64 səviyyə ilə məhdudlaşdırılır; DTD/entity və təkrarlanan XML ID-ləri qəbul edilmir.

ADOC/BDOC genişlənməsi olan fayl adi ZIP kimi qəbul edilmir. BDOC payload faylları yoxlanılan imzanın referensləri ilə əhatə edilməlidir. Mövcud imza dəstəyi inclusive C14N, RSA-SHA512 və SHA-256/SHA-512 digest-lərlə məhduddur; transforms dəstəyi yoxdur. Sertifikat trust chain, etibarlılıq müddəti və canlı OCSP/CRL yoxlanmır. PDF yoxlaması magic header səviyyəsindədir, digər binary-lər hesabatda unverified ola bilər; server fileHash alqoritmi təxmin edilmir.

Yalnız `META-INF` qovluğunun birbaşa daxilindəki ilk uyğun signature XML yoxlanır; əlavə imzalar ayrıca təsdiqlənmir. `mimetype`, `META-INF/manifest.xml` və birbaşa signature XML faylları payload əhatəsi tələbindən kənardır. Background yenidən başladıqda yaddaşdakı endirmə təsdiqi itə bilər; təsdiq alınmasa emal oxunma əməliyyatına keçmədən xəta ilə dayanır və yenidən başladılmalıdır.

Format təsnifatı tam orijinal ada və fayl baytlarına əsaslanır; saxlanacaq ad qısaldılarkən genişlənmə qorunur. `.pdf` adı altında adi ZIP rədd edilir. Arxivdə müşahidə olunan xüsusi halda BDOC-un imzası və bütün payload digest-ləri tam təsdiqlənərsə konteyner `.adoc` adı ilə saxlanır; ilkin ad `originalFileName` sahəsində qalır. XML imza hissələri seçilən Signature daxilində tələb olunan strukturla bağlanır. Confidential alias-larından hər hansı biri true-dursa fayl endirilmir; yanlış bayraq tipi rədd edilir.

İmzalama, approval, qeydiyyat, dispatch və başqa əməkdaşa yönləndirmə əməliyyatları yoxdur.

## Yoxlama

```powershell
npx playwright-core install chromium
npm run verify
```

`verify`: strict TypeScript, Biome, Vitest, Chrome build və native Chromium sınaqları. `test:browser` əsas smoke, `browser-audit-regressions.ts`, `browser-dashboard.ts` və `browser-attachments.ts` işlədir: panel input-ları, paralel start, gizli/qarışıq sətirlər, təhlükəli faylların rəddi, real download completion, SPA-dan sonra stop, ayar/status xətaları, klaviatura, responsive görünüş və kontrast yoxlanılır. AVIS sorğuları yaddaşda qarşılanır; canlı hesab istifadə edilmir. Browser sınağı toolbar `activeTab` jestini əvəz etmək üçün yalnız ayrıca test build-inə AVIS host icazəsi verir. Nəticələr `test-results/browser-report.json`, `test-results/browser-audit-regressions.json` və `test-results/dashboard-audit/report.json` altındadır. Əvvəlki `test-results/current-audit/` defect probe-ları tarixi sübutdur; düzgün davranışı tələb edən cari regression suite `tests/` daxilindədir.

`tests/capture-contracts.test.ts`, `tests/capture-consistency.test.ts` və `tests/capture-download-safety.test.ts` şəxsi məlumat daşımayan API müqavilələrini, endirmə zamanı dəyişən qoşmaları, format alias-larını, sessiya keçidini və server xətalarını yoxlayır. Lokal paket varsa `tests/capture-local.test.ts` beş real BDOC-u, 14 tam File Storage cavabını HTTP başlıqları ilə, bütün 20 status snapshot-ını və dörd original MHTML tapşırıq cədvəlini şəbəkəsiz yoxlayır. Saxlanmış HTML-də script-lər icra edilmir; cədvəl sınaqlarındakı oxunmuş statuslar test modelidir. Uyğun sənəd siyahısı olan 19 axında real qoşma/fayl baytları işlədilir; INTERNAL `H00291` üçün başqa sənədin siyahısı əvəz edilmir. Sonrakı oxunma təsdiqləri test modeli ilə yaradılır; müşahidə olunmuş capture cavabı kimi təqdim edilmir. Paket olmadıqda lokal sınaqlar ötürülür. Fərqli yol üçün `AVIS_CAPTURE_ROOT` verilə bilər. Real tokenlər testlərə və extension paketlərinə köçürülmür.

`tests/attachment-formats.test.ts` mətn, JSON, HTML kodlaması, Office/ZIP və digər binary formatları yoxlayır. `AVIS_ATTACHMENT_CAPTURE_INDEX` yalnız fayl gövdələri, qoşma metadatası və seçilmiş cavab başlıqlarından hazırlanmış lokal indeksə yönəldildikdə iki yeni arxivin 16 cavabı da sınağa daxil edilir. Replay-də serverin sonrakı status keçidləri modelləşdirilir. Native Chromium sınağı JSON, UTF-16 HTML, CSV və Office HTML fayllarının diskdəki baytlarını da tutuşdurur.

Upstream-in dəyişməz səkkiz faylı `tests/fixtures/upstream/` daxilində saxlanılıb. Provenance testləri hash/blob/tree uyğunluğunu qoruyur; düzəldilmiş runtime-ın legacy xətaları təkrar etməsi tələb olunmur. Mövcud lokal upstream klonunu ayrıca yoxlamaq üçün:

```powershell
npm run audit:upstream -- .migration/source-review
```

Texniki axın: [ARCHITECTURE.md](ARCHITECTURE.md). Mənbə keçidi: [MIGRATION.md](MIGRATION.md).
