# AVIS Raw Capture

Chrome Manifest V3 extension. Portalda analiz və avtomatlaşdırma aparmır; AVIS/KARG-də istifadəçinin real brauzer gedişi zamanı görünən UI, route, network metadata və yüklənmiş statik client resurslarını lokal saxlayıb JSON/ZIP ixrac edir.

Texniki təhvil və export sxemi: [AGENT-HANDOFF.md](AGENT-HANDOFF.md). Kod baxışının detalları və məhdudiyyətlər: [AUDIT.md](AUDIT.md).

## Quraşdırma

1. Reponu endir.
2. Chrome-da `chrome://extensions` → Developer mode → Load unpacked.
3. `raw-capture` qovluğunu seç.
4. AVIS/KARG HTTPS portalını aç.
5. Extension popup-da **Capture başlat** bas və yalnız açıq portal origin-i üçün icazə ver.
6. Capture zamanı portalın bölmələrinə özün keç. Sol menyuları, tabları, dropdown-ları, accordion-ları və modalları aç.
7. Cədvəllərdə səhifələmə, filtrlər və axtarışlarla maraqlandığın görünüşləri yarat; uzun səhifələrdə aşağıya scroll et ki, lazy-loaded kontent yüklənsin.
8. Lazım olduqda **Bu səhifənin snapshot-ını çək** istifadə et. Bitirdikdə **Dayandır** et.
9. Əvvəlcə JSON və ZIP ixrac et. Sonra sessiyanı **Sil** ilə təmizlə; yalnız bundan sonra yeni sessiya başlat.

## Toplanan məlumat

- DOM node ağacı, parent-child əlaqələri, görünmə statusu, təhlükəsiz atributlar, test ID-lər və interaktiv UI etiketləri.
- Menyu, düymə, link, tab və form nəzarətlərinə click/change/submit, input (dəyərsiz), focus in/out, təhlükəsiz klaviatura naviqasiyası, pointer-enter və scroll hadisələri.
- Açıq Shadow DOM ağacları və eyni-origin iframe sənədləri ayrıca frame qeydləri ilə müşahidə olunur; iframe URL-ləri və çərçivə metadata-sı snapshot-a daxil edilir.
- Form adları və field metadata-sı; daxil edilən dəyərlər saxlanmır.
- Fetch/XHR metodları, URL origin/path şablonları, query parametr adları və dəyərsiz inferred tipləri, header adları, body field adları və JSON request/response key/type sxemləri.
- Chrome `webRequest` lifecycle hadisələri: before-request, headers, completed və error; requestId eyni sorğunun mərhələlərini əlaqələndirməyə kömək edir.
- WebSocket/EventSource URL metadata-sı; mesaj payload-ları saxlanmır.
- SPA route dəyişiklikləri (pushState, replaceState, hashchange, popstate), Resource Timing, script/style siyahıları, storage key adları, IndexedDB DB ad/version və service worker metadata-sı.
- Eyni origin-dən yüklənmiş JS/MJS/CSS/source map/JSON/SVG/WASM/font resurslarının raw byte-ları ZIP-ə daxil edilir.

## Capture zamanı edilməli olanlar

Bu alət saytın bütün mümkün vəziyyətlərini özü kəşf etmir. Tam inventar üçün portalı insan kimi gəzmək lazımdır: hər əsas route-u aç, submenu və modal-ları ayrıca aç, cədvəl səhifələrini gəz, filtrləri yoxla, lazy-load üçün scroll et və görünüş dəyişəndən sonra snapshot al. Yalnız həmin sessiyada brauzerin həqiqətən çağırdığı endpoint-lər qeydə düşür.

## Məxfilik və təhlükəsizlik

JWT, Authorization/Cookie dəyərləri, storage values, input values, request/response body dəyərləri, API response body-ləri, sənəd/qoşma binary-ləri və inline script mətnləri saxlanmır. JSON payload-ları yalnız key/type schema kimi yazılır. Uzun UUID, rəqəm və opaque ID-lər URL path-lərdə maskalanır. Bununla belə, görünən menyu/düymə/link etiketləri və bəzi HTML atributları saxlanır; orada əməkdaş, istifadəçi və ya vergi ödəyici adı ola bilər. Export-u başqa yerə göndərməzdən əvvəl yoxla və mümkün olduqda sınaq məlumatlarından istifadə et. ZIP-dəki raw JS/source map/JSON faylları da daxili endpoint və konfiqurasiya adlarını göstərə bilər; onları ictimai yerə paylaşma.

Extension heç bir düyməni avtomatik klikləmir, state dəyişdirən API çağırmır və request-ləri bloklamır/dəyişdirmir. **Dayandır** worker-də sessiyanı inactive edir və main frame üçün page hook pause mesajı göndərir; allFrames child-frame hook-larının hamısının dayandığına zəmanət yoxdur. Hazırkı popup mövcud session id olduqda Start düyməsini deaktiv etdiyindən UI üzərindən Resume dəstəklənmir. Statik faylları ZIP-ə daxil etmək üçün eyni origin-dən credentials ilə ayrıca GET edir; session yalnız HTTPS origin ilə işləyir.

## Limitlər — tam sayt dump-ı deyil

- Backend source code, verilənlər bazası, server-side route-lar və çağırılmamış endpoint-lər brauzerdən əldə edilmir.
- Yalnız açıq Shadow DOM və capture origin-i ilə uyğun gələn/host icazəsi olan iframe-lər gəzilir. Closed Shadow DOM və icazəsiz cross-origin iframe-lərin daxili UI-sı əldə edilmir.
- Açılmamış route, submenu, modal və ya istifadə olunmamış UI vəziyyəti inventarda olmayacaq.
- Eyni-origin statik fayllar endirilir. Başqa origin/CDN resursları metadata-da görünə bilər, amma raw faylları avtomatik götürülmür.
- WebSocket/EventSource mesajları və API response body-ləri saxlanmır.
- Yalnız cari capture sessiyası popup-dan ixrac olunur; əvvəlki sessiyanı itirməmək üçün yeni sessiya köhnəsi ixrac/silinənədək bloklanır.
- DOM snapshot limiti 14,000 node, hər səhifə/frame üçün maksimum 180 snapshot, sessiya üzrə 50,000 rekord, 500 asset, hər asset üçün 8 MB və ümumilikdə 100 MB-dır.
- Chrome host icazələri yalnız istifadəçinin icazə verdiyi portal origin-i əhatə edir. Başqa origin-lər üçün ayrıca icazə/implementasiya tələb olunur.

## İxrac

- **JSON**: sessiya, DOM/network/UI qeydləri və asset metadata.
- **ZIP**: yuxarıdakılar və yüklənmiş statik resursların raw faylları (`assets/` altında).

`temp.json` kimi Webpack dependency trace faylları ayrıca analiz artefaktlarıdır; onlar bu extension-un capture export-u sayılmır.
