These small files contain synthetic test data only, never captured documents.

`pixels.png`, `pixels.jpg`, `pixels.gif` and `pixels.tiff` are 4×4 RGB (23,85,140)
images written and independently decoded by Pillow 13.0.0. `workbook.xls` was
written by xlwt 1.3.0 with a `Fixture` sheet containing `AVIS synthetic fixture`
and the number 123. `empty.7z` is an empty 7z archive: version 0.4, next-header
bytes 01 00, with independently calculated start/next-header CRC32 values.

These fixtures test bounded structural checks, not complete Office rendering,
image decoding in the extension, or archive payload verification. The ZIP and
signed BDOC tests have their separate CRC/digest/cryptographic checks.
