**AVİS: qoşma məzmununu endirmədən oxunma təsdiqi — arxiv təhlili**

Tarix: 10 dekabr 2026. Mənbə: `C:\Users\Acer\Downloads\avis.zip`.

Arxivdə faylsız emal üçün konkret API müqaviləsi və iki ekranın lokal yoxlamasını keçən mexanizm tapıldı. Lakin dörd bildiriş növünün hamısında heç bir qoşma almadan serverdə oxunma statusunun dəyişdiyi bu qeydlərlə sübut olunmur. Ən güclü namizəd `AdminDocReview` üçün ayrıca `review/downloaded` əməliyyatıdır. Digər növlər üçün `HEAD + X-Task-Id` və birbaşa oxunma sorğusunun server tərəfindən qəbul edilməsi ayrıca yoxlanmalıdır.

Bu iş analiz və təcrid olunmuş kod sınaqlarıdır. Mövcud 2.2.23 genişlənməsinin fayl endirən davranışı bu analiz zamanı dəyişdirilməyib; faylsız buraxılış hazırlanmayıb.

**Tələbin dəqiq mənası və yoxlama sərhədi**

Məqsəd qoşmanın məzmununu nə diskə, nə də arxa planda brauzer yaddaşına almaqdır. Status, bildiriş məlumatı və təsdiq üçün kiçik API sorğuları lazım ola bilər. Bir bildirişin təsdiqi və ya xətası müəyyənləşdikdən sonra növbəti bildirişə keçilməlidir. Ayrı bildirişdəki xəta qalan növbəni dayandırmamalıdır.

Arxivin 3 917 üzvünün CRC bütövlüyü yoxlanıldı. 2 910 `.ts`, `.tsx` və `.js` mənbə faylında endirmə/oxunma əlaqələri axtarıldı; uyğun 24 fayl, əlaqəli fayl API-ləri, qoşma düyməsinin yığılmış kodu, statuslar və təsdiq funksiyaları ətraflı araşdırıldı. HAR-dakı 651 qeyd, WARC strukturu və inventarın 19 979 hadisəsi qarşılaşdırıldı. Bütün sənədlərin məzmunu bu araşdırmanın predmeti deyil.

| Göstərici | Nəticə |
| --- | --- |
| ZIP ölçüsü | 646 191 101 bayt |
| Açılmış üzvlərin ümumi ölçüsü | 645 044 173 bayt |
| SHA-256 | `728588abf54154e46b3d9fa180a7e2bb46d4171fed70c4fcc962160d7e0f3284` |
| HAR | 651 qeyd |
| WARC | 640 request, 640 response, 335 resource, 1 warcinfo |
| Qoşma sorğuları | 14 GET, 5 HEAD |
| Fərdi oxunma sorğuları | 4; hamısı HTTP 200 və boş cavab gövdəsi |
| `review/downloaded` üçün qeydə alınmış sorğu | 0; HAR, WARC və inventarda müşahidə olunmur |

WARC sorğularının URL təkrarları HAR-da mövcuddur; HAR-da əlavə 11 URL qeydi var. `coverage.json` 640 HTTP mübadiləsi göstərir. Həmin 640 cavabın 580-i captured, 14-ü empty, 31-i unavailable, 12-si budget, 3-ü partial kimi qeydə alınıb. Storage və runtime görüntüləri də tam deyil. Buna görə “arxivdə yoxdur” nəticəsi yalnız bu çəkilişə aiddir. Server kodu və verilənlər bazası arxivdə yoxdur.

Şəxsi identifikatorlar və sessiya məlumatları çıxarılmış nəticələr [JSON sübut faylındadır](evidence/avis-no-download-analysis-2026-12-10.json). `H00019` kimi işarələr HAR siyahısının 1-dən başlayan sıra nömrələridir; `T01` və `F01` anonim bildiriş/fayl işarələridir.

**“Endirilib” üçün iki ayrı mexanizm var**

Brauzerin lokal yaddaşında bu açar saxlanır:

```text
downloaded-files-task-ids_<userFin>
```

Qiyməti faylların deyil, bildirişlərin ID siyahısıdır. `Storage.getDownloadedFiles()` siyahını oxuyur; `useFileController` ID-nin siyahıda olub-olmadığını yoxlayır. TasksTable-dəki `handleOnDownloadAttachment` yalnız `attachment.main` olduqda həmin bildirişin ID-sini əlavə edir. Bu lokal yoxlama bütün qoşmaların sayını, baytlarını və diskdə saxlanmasını təsdiqləmir.

Arxivdəki storage görüntülərində bu açar həqiqətən mövcuddur. Açar istifadəçiyə görə ayrılır; başqa istifadəçinin siyahısı cari bildiriş üçün sübut sayıla bilməz.

İkinci mexanizm serverdəki `downloaded` və ya `isDownloaded` statusudur. Lokal siyahını dəyişmək server statusunun da dəyişdiyi demək deyil.

| Bildiriş növü | Portalın oxunma pəncərəsini açmazdan əvvəl yoxladığı məlumat | Faylsız yol barədə nəticə |
| --- | --- | --- |
| `AdminDocReview` | “Mənim tapşırıqlarım” axınında lokal ID siyahısı; siyahı uyğun gəlmirsə serverdə `downloaded` | Lokal qeyd pəncərəni açır. Əlavə olaraq generated API-də ayrıca endirmə təsdiqi əməliyyatı var. |
| `IntDocExamine` | Eyni lokal yoxlama, sonra serverdə `downloaded` | Lokal qeyd pəncərəni açır. Ayrıca endirmə təsdiqi əməliyyatı araşdırılan API-lərdə tapılmadı. |
| `ExamineDoc` / KARG | `useWarningModal` → `useCheckIfDownloaded` vasitəsilə serverdə `downloaded` | Lokal siyahı bu yoxlamanı keçmir. |
| `OutDocExamine` | Serverdə `isDownloaded`; həm fərdi, həm “Mənim tapşırıqlarım” axınında | Lokal siyahı bu yoxlamanı keçmir. |

Ümumi toplu əməliyyat hook-ları da server statuslarını yoxlayır. Bir ekranda işləyən lokal qeyd bütün ekranlara tətbiq olunan həll deyil.

**Lokal yoxlamanı faktiki kodla sınaqdan keçirdim**

Arxivdən çıxarılmış `checkIfDownloaded` funksiyaları TypeScript AST vasitəsilə seçilərək sintetik yaddaş və statusla icra edildi. Həqiqi sessiya, şəbəkə və ya portal əməliyyatı istifadə edilmədi.

| Sınaq | Server üçün modelləşdirilən status | Status API çağırışı | Nəticə |
| --- | --- | --- | --- |
| Admin, ID lokal siyahıda yoxdur | `downloaded=false` | 1 | Xəta pəncərəsi |
| Admin, ID lokal siyahıdadır | `downloaded=false` | 0 | Oxunma təsdiqi pəncərəsi |
| Internal, ID lokal siyahıda yoxdur | `downloaded=false` | 1 | Xəta pəncərəsi |
| Internal, ID lokal siyahıdadır | `downloaded=false` | 0 | Oxunma təsdiqi pəncərəsi |

Bu, brauzerdəki maneənin keçildiyini sübut edir. Sonrakı POST/PUT sorğusunu serverin qəbul etdiyini sübut etmir. Genişlənmə API-yə birbaşa müraciət etdiyindən, təkcə lokal yaddaşı dəyişmək onun indiki server yoxlamalarını da aradan qaldırmaz.

**AdminDocReview üçün ayrıca təsdiq API-si**

Generated `order.ts` faylında `reviewTaskMainAttachmentDownloaded` aşağıdakı sorğunu yaradır:

```http
PUT /api/order/public/v1/tasks/review/downloaded/{taskNumber}
```

Bu müqavilədə yalnız `taskNumber` tələb olunur: fayl ID-si, fayl gövdəsi və əlavə payload yoxdur. Sorğunu yaradan funksiyanın ayrıca icrası da bunu təsdiqlədi. Bu səbəbdən sıfır qoşma məzmunu ilə “endirilib” vəziyyətini yaratmaq üçün ən birbaşa namizəddir.

Yoxlanacaq ardıcıllıq belədir:

```text
Cari bildiriş və icazə verilən əməliyyatları yoxla
→ PUT review/downloaded/{taskNumber}
→ GET tasks/exec/review/{taskNumber}: downloaded=true təsdiqini gözlə
→ reviewComplete əməliyyatının hələ mümkün olduğunu yoxla
→ PUT review/complete/{taskNumber}, body: {"comment":""}
→ serverdə familiarized=true və ya təsdiqlənmiş tamamlanma vəziyyətini yoxla
→ növbəti bildiriş
```

Burada `downloaded=true` oxunmanın tamamlanması deyil. Admin statusunda ayrıca `familiarized` sahəsi mövcuddur. Tamamlanma yalnız uyğun server vəziyyəti ilə təsdiqlənməlidir.

Məhdudiyyət: bu endirmə təsdiqi endpoint-i frontend müqaviləsində var, lakin çəkilişdə çağırılmayıb. Fayl əvvəl alınmadan çağırılanda serverin onu qəbul edib-etmədiyi naməlumdur. Hazır genişlənmədə həmin endpoint artıq əsas fayl endirildikdən sonra istifadə edilir; onun mövcudluğu indiki endirmə addımının avtomatik olaraq çıxarıla biləcəyini sübut etmir.

**HEAD barədə mühüm fərq**

Fayl API-sinin HEAD arqument tipində `X-Task-Id` nəzərdə tutulub:

```ts
type GetFileHeadPublicV2FileApiArg = {
  fileId: string;
  'X-Task-Id'?: string;
};
```

Amma sorğunu yaradan kod həmin başlığı göndərmir:

```ts
query: queryArg => ({
  url: '/v2/file',
  method: 'HEAD',
  params: { fileId: queryArg.fileId },
})
```

GET sorğusunda isə `headers: { 'X-Task-Id': ... }` var. Hər iki generatora eyni sintetik arqumentlər verilərək bu fərq icra ilə yoxlanıldı. `useGetFilesSize` HEAD-dən faylın ölçüsünü öyrənmək üçün istifadə edir.

Arxivdəki beş HEAD sorğusunun hamısında `X-Task-Id` yoxdur. Hamısı HTTP 200 alır, cavab məzmununun ölçüsü sıfırdır. HAR-dakı `bodySize` bəzi HEAD qeydlərində resursun uzunluğunu göstərdiyinə görə onu faktiki alınmış qoşma baytı kimi şərh etmək olmaz; `content.size` bu qeydlərdə 0-dır.

| Şəbəkə ardıcıllığı | Müşahidə |
| --- | --- |
| `H00295 → H00296 → H00297` | Eyni bildiriş üçün `isDownloaded=false`; HEAD; yenə `false` |
| `H00307 → H00308 → H00309` | Eyni bildiriş üçün `isDownloaded=false`; HEAD; yenə `false` |

Beləliklə, arxivdə istifadə edilən adi HEAD bu vəziyyətlərdə statusu dəyişdirmir. Yoxlanmağa dəyər fərqli sorğu budur:

```http
HEAD /api/file-storage/public/v2/file?fileId={cariBildirişinƏsasFaylı}
X-Task-Id: {cariBildirişinIDsi}
```

Bu variant çəkilişdə yoxdur. Arqument tipində başlığın olması faydalı ipucudur, serverin HEAD zamanı endirmə hadisəsi yaratdığına zəmanət deyil. Nəticə yalnız eyni bildirişin server statusunu əvvəl və sonra müqayisə etməklə müəyyənləşdirilə bilər.

**Oxunma sorğularında fayl sübutu göndərilmir**

| Növ | Fərdi oxunma əməliyyatı | Payload |
| --- | --- | --- |
| Admin | `PUT /api/order/public/v1/tasks/review/complete/{taskNumber}` | `{"comment":""}` |
| KARG | `POST /api/karg/public/v1/incoming/tasks/exec/{taskId}/markAsRead` | `{"comment":""}` |
| Internal | `POST /api/internal/public/v1/tasks/acquaintce/{taskNumber}/markAsRead` | `{"comment":""}` |
| Outgoing | `POST /api/outgoing/public/v1/tasks/acquaintance/{taskNumber}/markAsRead` | `{"comment":""}` |

Dörd generator faktiki icra edilərək bu payload-lar təsdiqləndi. Fayl baytı, qoşma siyahısı, checksum və `downloaded:true` sahəsi göndərilmir. Bununla belə, server öz yaddaşındakı endirmə statusuna baxa bilər. Request gövdəsində yoxlamanın olmaması serverdə yoxlamanın olmaması demək deyil.

Arxivdə `H00019`, `H00031`, `H00057` və `H00453` sorğuları HTTP 200 alır. Hər birindən əvvəl uyğun bildiriş ID-si ilə faktiki File Storage GET qeydi var. Internal üçün fərdi `markAsRead` sorğusu müşahidə olunmur. Həmin dörd 200 cavabından sonra müvafiq status endpoint-ində `isRead=true`/`familiarized=true` keçidi bu seçilmiş ardıcıllıqlarda göstərilmir. Buna görə onlar sıfır faylla tamamlanmanın sübutu sayılmır.

**Diskə yazmamaq və faylı almamaq fərqlidir**

Qoşma düyməsinin yığılmış kodu `fileId` və `X-Task-Id` ilə GET çağırır. Uğurlu cavab `response.blob()` ilə alınır, sonra lokal callback və faylın açılması/saxlanması mexanizmi işləyir. Portalın həmin callback-i Chrome-un diskə yazmanı bitirməsini gözləmir.

Deməli, faylı yaddaşa alıb diskə yazmamaq mümkündür, amma bu, qoyulan sıfır qoşma məzmunu tələbinə uyğun deyil. GET-i başladıb dərhal dayandırmaq və ya Range ilə bir hissəsini almaq da həmin tələbi təmin edən həll kimi qəbul edilə bilməz. Faylsız rejimdə gizli GET ehtiyat yolu olmamalıdır.

**Bildiriş ID-si və növbə üçün əlavə tapıntılar**

Eyni `F12` faylı müxtəlif bildiriş ID-ləri ilə GET edilib. `T10` üçün GET olduğu vaxtlarda `T08` statusu hələ `false` qalır. Bu, fayl ID-sinə əsasən bütün bildirişləri “endirilib” saymağın yanlış olduğunu göstərir. Hər sorğu və son status yoxlaması cari bildirişə bağlanmalıdır.

Portalın bəzi oxunma hook-ları `useParallelMutations` istifadə edir. Əlavə olaraq, arxivdəki Admin `onSubmitSendForReview` funksiyasında çoxlu ID üçün paralel çağırışdan sonra `return` yoxdur: funksiya birinci ID üçün fərdi çağırışa da keçir. İki sintetik ID ilə sınaqda paralel hissəyə A və B, əlavə fərdi hissəyə yenidən A ötürüldü. Bu, arxiv frontend-indəki ayrıca müşahidədir; mövcud genişlənmədə bildirilən problemin səbəbi kimi sübut edilməyib.

Internal generated API-də bəzi toplu metod adları ilə URL-lərin mənası da uyğun gəlmir: məsələn, `reviewTaskSendReviewersBulk` adı `markAsRead/bulk` URL-sinə bağlanır. İşçi yönləndirmə əməliyyatları ilə oxunmanı qarışdırmamaq üçün fərdi, yuxarıda göstərilən müqavilələr əsas götürülməlidir.

**Tətbiq qərarı və qəbul meyarları**

Tövsiyə edilən yanaşma faylsız təsdiqi hər bildiriş növü üçün ayrıca təsdiqlənən API yolu kimi qurmaqdır. Lokal yaddaşı və ya server cavabını saxtalaşdırmaq nəticənin serverdə saxlanıldığını göstərə bilməz.

1. Cari bildirişin ID-si, növü, statusu və uyğun oxunma əməliyyatı yoxlanır. Əvvəldən `downloaded=true` olan bildiriş üçün qoşma sorğusu tələb edilmədən oxunma mərhələsi yoxlanıla bilər.
2. Admin üçün ayrıca `review/downloaded` əməliyyatı sıfır qoşma GET-i ilə yoxlanır. Digər növlərdə `HEAD + X-Task-Id` yalnız eyni bildirişdə server statusunu dəyişdirdiyi sübut olunarsa istifadə edilir.
3. Serverin `downloaded=false` olduğu halda birbaşa oxunma əməliyyatını qəbul etməsi alternativ yoxlama mövzusudur. Bunu frontend-in lokal yoxlamasından çıxarılan nəticə kimi qəbul etmək olmaz.
4. Yalnız qəbul edilmiş yol üzərindən fərdi oxunma sorğusu göndərilir; son status serverdən təsdiqlənir. HTTP 200 təkbaşına tamamlanma meyarı deyil.
5. Bildirişin təsdiqi və ya müəyyən edilmiş vaxt həddində xətası qeydə alınır, sonra növbəti bildirişə keçilir. Bir bildirişin xətası qalanlarını dayandırmır; uğursuz bildiriş uğurlu göstərilmir.

Canlı qəbul sınağında yeni, əvvəl endirilməmiş bir bildiriş üçün qoşma məzmununu alan File Storage GET/POST sayı 0, yaranan qoşma Blob və native download sayı 0 olmalıdır. Eyni bildirişin statusu əməliyyatdan əvvəl və sonra müqayisə edilməli, oxunmanın həqiqətən serverdə saxlandığı təsdiqlənməlidir. Növbəti bildirişə keçid yalnız cari nəticədən sonra olmalıdır. Sessiya və ya istifadəçi dəyişərsə, başqa sessiyanın icazələri ilə davam etmək olmaz.

Bu sessiyada həmin canlı sübut əldə edilmədi: AVİS hostuna birbaşa çıxış cəhdi DNS həllində uğursuz oldu. Arxivdəki sessiya məlumatları canlı sorğu üçün təkrar istifadə edilmədi. Hazır nəticə: Admin üçün konkret faylsız təsdiq namizədi, iki ekran üçün sübut edilmiş lokal yoxlama yolu, HEAD başlığı ilə bağlı dəqiq fərq və tətbiqin hansı server yoxlamalarından asılı olduğu müəyyənləşdirildi.

**Mənbə göstəriciləri və təkrar yoxlama**

Generated API-lərin və əsas hook-ların tam arxiv yolları, SHA-256-ları, uyğun sətirləri JSON sübut faylının `sourceMatches` hissəsindədir. Əsas istinadlar:

| Arxivdəki mənbə | Vacib hissə |
| --- | --- |
| `44__order.ts`, sətir 398 və 407 | Endirmə təsdiqi və `reviewComplete` |
| `404__useFileController.ts`, sətir 4 | Bildiriş ID-si üzrə lokal yoxlama |
| `Storage` mənbəyi, sətir 137 | İstifadəçiyə aid endirmə siyahısı |
| `useAdminDocExamine.tsx`, sətir 178 | Lokal yoxlama və server yoxlamasına keçid |
| `useIntDocExamine.tsx`, sətir 164 | Lokal yoxlama və server yoxlamasına keçid |
| `useOutDocExamine.tsx`, sətir 206 | Serverdən `isDownloaded` yoxlaması |
| Generated `fileStorage.ts`, sətir 9, 26 və 132 | HEAD/GET fərqi və `X-Task-Id` arqumenti |
| `useGetFilesSize.ts` | HEAD-in ölçü sorğusu kimi istifadəsi |
| TasksTable `index.tsx`, sətir 357 | Yalnız əsas qoşma üçün lokal qeyd |

Yerli analiz vasitələri: [arxiv yoxlayıcısı](../.migration/read-without-files/audit_archive.py) və [frontend funksiyalarının təcrid olunmuş sınağı](../.migration/read-without-files/check-captured-controls.mjs). Onlar `.migration` altında saxlanılıb və buraxılış paketinə daxil edilmir. JSON sübut faylı analiz və sınaq nəticələrinin şəxsi məlumatlardan təmizlənmiş, bu hesabatla birlikdə saxlanan nüsxəsidir.
