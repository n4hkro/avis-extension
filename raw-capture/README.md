# AVIS Raw Capture

Ayrıca Chrome Manifest V3 extension. Analiz və avtomatlaşdırma aparmır; portalın brauzerdə görünən UI/şəbəkə metadata-sını və eyni-origin statik client resurslarını lokal saxlayıb JSON/ZIP ixrac edir.

## Quraşdırma
1. Reponu endir.
2. Chrome chrome://extensions → Developer mode → Load unpacked.
3. raw-capture qovluğunu seç.
4. AVIS/KARG HTTPS portalını aç, extension popup-da Capture başlat bas və origin icazəsini təsdiqlə.
5. Portalın bütün bölmələrinə özün keç, menyu/dropdown/accordion-ları aç. Lazım olduqda Bu səhifənin snapshot-ını çək bas.
6. Dayandır, JSON və ya ZIP ixrac et.

## Qeydə alınır
DOM ağacı və atributlar; menyu/düymə/link/label başlıqları; istifadəçi klikləri; form field adları; Chrome webRequest ilə brauzer səviyyəsində request lifecycle (before-request, headers, completed, error); Chrome webRequest, Fetch/XHR metodları və endpoint-ləri; request/response header adları; body field name/type sxemləri; response status/MIME/ölçü və JSON schema; WebSocket/EventSource URL-ləri; resource timing; SPA route dəyişiklikləri; storage key adları (values yox); IndexedDB DB adları/version; service worker metadata-sı.

ZIP-ə eyni origin-də yüklənmiş JS/MJS/CSS/source map/WASM/font faylları raw byte-ları ilə əlavə olunur. Limit: 500 fayl, 8 MB/fayl, cəmi 100 MB.

## Məxfilik
JWT, Authorization/Cookie dəyərləri, storage values, input values, request/response body dəyərləri, API response body-ləri, sənəd/qoşma binary-ləri, cədvəl sətirlərindəki şəxsi mətnlər və inline script mətnləri saxlanmır. JSON payload-ları yalnız key/type schema kimi yazılır.

## Sərhədlər
Yalnız brauzerin yüklədiyi və icazə verilən origin daxilindəki client-side resurslar görünür. Backend source code, çağırılmamış endpoint-lər, açılmayan UI və icazəsiz cross-origin fayllar əldə edilmir. Bütün bölmələri toplamaq üçün onları əl ilə açmaq lazımdır; state dəyişdirən düymələr avtomatik kliklənmir.
