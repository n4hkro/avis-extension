import { webcrypto } from "node:crypto";
import { deflateRawSync } from "node:zlib";

export interface ZipFixtureEntry {
  name: string;
  body: string | Uint8Array<ArrayBuffer>;
  method?: number;
  flags?: number;
  corruptCrc?: boolean;
  localName?: string;
  declaredSize?: number;
  rawName?: Uint8Array<ArrayBuffer>;
  extra?: Uint8Array<ArrayBuffer>;
  omitDescriptor?: boolean;
  descriptorSignature?: boolean;
  startDisk?: number;
}

export function crc32(bytes: Uint8Array): number {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
    }
  }
  return (value ^ 0xffffffff) >>> 0;
}

export function unicodePathExtra(
  rawName: Uint8Array,
  name: string,
): Uint8Array<ArrayBuffer> {
  const unicode = new TextEncoder().encode(name);
  const extra = new Uint8Array(9 + unicode.length);
  const view = new DataView(extra.buffer);
  view.setUint16(0, 0x7075, true);
  view.setUint16(2, 5 + unicode.length, true);
  extra[4] = 1;
  view.setUint32(5, crc32(rawName), true);
  extra.set(unicode, 9);
  return extra;
}

/** Build real ZIP bytes independently, using Node's deflater where requested. */
export function zipFixture(
  entries: ZipFixtureEntry[],
  zip64 = false,
): Uint8Array<ArrayBuffer> {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let localOffset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.rawName ?? Buffer.from(entry.name));
    const localName =
      entry.localName === undefined ? name : Buffer.from(entry.localName);
    const extra = Buffer.from(entry.extra ?? []);
    const flags = entry.flags ?? 0x800;
    const bytes = Buffer.from(entry.body);
    const method = entry.method ?? 0;
    const compressed = method === 8 ? deflateRawSync(bytes) : bytes;
    const crc = (crc32(bytes) ^ (entry.corruptCrc ? 1 : 0)) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    if (!(flags & 8)) {
      local.writeUInt32LE(crc, 14);
      local.writeUInt32LE(compressed.length, 18);
      local.writeUInt32LE(entry.declaredSize ?? bytes.length, 22);
    }
    local.writeUInt16LE(localName.length, 26);
    local.writeUInt16LE(extra.length, 28);
    const descriptor =
      flags & 8 && !entry.omitDescriptor
        ? Buffer.alloc(entry.descriptorSignature === false ? 12 : 16)
        : Buffer.alloc(0);
    if (descriptor.length) {
      const p = descriptor.length === 16 ? 4 : 0;
      if (p) descriptor.writeUInt32LE(0x08074b50);
      descriptor.writeUInt32LE(crc, p);
      descriptor.writeUInt32LE(compressed.length, p + 4);
      descriptor.writeUInt32LE(entry.declaredSize ?? bytes.length, p + 8);
    }
    localParts.push(local, localName, extra, compressed, descriptor);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(entry.declaredSize ?? bytes.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(extra.length, 30);
    central.writeUInt16LE(entry.startDisk ?? 0, 34);
    central.writeUInt32LE(localOffset, 42);
    centralParts.push(central, name, extra);
    localOffset +=
      local.length +
      localName.length +
      extra.length +
      compressed.length +
      descriptor.length;
  }
  const locals = Buffer.concat(localParts);
  const central = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(zip64 ? 0xffff : entries.length, 8);
  end.writeUInt16LE(zip64 ? 0xffff : entries.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(locals.length, 16);
  return Uint8Array.from(Buffer.concat([locals, central, end]));
}

function der(tag: number, content: Uint8Array): Buffer<ArrayBuffer> {
  const bytes = Buffer.from(content);
  const lengthBytes: number[] = [];
  let remaining = bytes.length;
  do {
    lengthBytes.unshift(remaining & 0xff);
    remaining >>>= 8;
  } while (remaining);
  const length =
    bytes.length < 128
      ? Buffer.from([bytes.length])
      : Buffer.from([0x80 | lengthBytes.length, ...lengthBytes]);
  return Buffer.concat([Buffer.from([tag]), length, bytes]);
}

function sequence(...items: Uint8Array[]): Buffer<ArrayBuffer> {
  return der(0x30, Buffer.concat(items));
}

function integer(bytes: Uint8Array): Buffer<ArrayBuffer> {
  return der(
    0x02,
    bytes[0]! & 0x80 ? Buffer.concat([Buffer.from([0]), bytes]) : bytes,
  );
}

let signingKeys: Promise<webcrypto.CryptoKeyPair> | undefined;

export interface BdocFixtureOptions {
  transformXml?: (xml: string) => string;
  extraFiles?: ZipFixtureEntry[];
  canonicalizationMethod?: string;
  signatureMethod?: string;
  digestAlgorithm?: string;
  referenceUri?: string;
  transforms?: boolean;
  corruptDigest?: boolean;
  corruptSignature?: boolean;
  corruptCertificateDigest?: boolean;
  mismatchedCertificate?: boolean;
}

/**
 * A real RSA signature, payload digest and certificate digest. The synthetic
 * certificate has the DER structure the engine reads; it is deliberately not
 * a trusted X.509 chain, which the upstream engine does not verify.
 */
export async function signedBdocFixture(
  options: BdocFixtureOptions = {},
): Promise<Uint8Array<ArrayBuffer>> {
  signingKeys ??= webcrypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-512",
    },
    true,
    ["sign", "verify"],
  );
  const keys = await signingKeys;
  const jwk = await webcrypto.subtle.exportKey("jwk", keys.publicKey);
  const modulus = Buffer.from(jwk.n!, "base64url");
  const exponent = Buffer.from(jwk.e!, "base64url");
  const certificateModulus = Buffer.from(modulus);
  if (options.mismatchedCertificate)
    certificateModulus[certificateModulus.length - 1]! ^= 1;
  const spki = sequence(
    sequence(),
    der(
      0x03,
      Buffer.concat([
        Buffer.from([0]),
        sequence(integer(certificateModulus), integer(exponent)),
      ]),
    ),
  );
  const certificate = sequence(
    sequence(
      integer(Buffer.from([1])),
      sequence(),
      sequence(),
      sequence(),
      sequence(),
      spki,
    ),
  );
  const payload = Buffer.from("%PDF-1.7\nSigned BDOC fixture");
  const digest = Buffer.from(
    await webcrypto.subtle.digest(
      options.digestAlgorithm === "http://www.w3.org/2001/04/xmlenc#sha256"
        ? "SHA-256"
        : "SHA-512",
      payload,
    ),
  ).toString("base64");
  const certDigest = Buffer.from(
    await webcrypto.subtle.digest("SHA-512", certificate),
  ).toString("base64");
  const corrupt = (text: string) =>
    (text[0] === "A" ? "B" : "A") + text.slice(1);
  const ds = "http://www.w3.org/2000/09/xmldsig#";
  const sha512 = "http://www.w3.org/2001/04/xmlenc#sha512";
  const c14n = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
  const rsa = "http://www.w3.org/2001/04/xmldsig-more#rsa-sha512";
  const signedInfoBody =
    '<CanonicalizationMethod Algorithm="' +
    (options.canonicalizationMethod ?? c14n) +
    '"></CanonicalizationMethod>' +
    '<SignatureMethod Algorithm="' +
    (options.signatureMethod ?? rsa) +
    '"></SignatureMethod>' +
    '<Reference URI="' +
    (options.referenceUri ?? "document.pdf") +
    '">' +
    (options.transforms ? "<Transforms></Transforms>" : "") +
    '<DigestMethod Algorithm="' +
    (options.digestAlgorithm ?? sha512) +
    '"></DigestMethod>' +
    "<DigestValue>" +
    (options.corruptDigest ? corrupt(digest) : digest) +
    "</DigestValue></Reference>";
  const canonicalSignedInfo =
    '<SignedInfo xmlns="' + ds + '">' + signedInfoBody + "</SignedInfo>";
  let signature = Buffer.from(
    await webcrypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      keys.privateKey,
      Buffer.from(canonicalSignedInfo),
    ),
  ).toString("base64");
  if (options.corruptSignature) signature = corrupt(signature);
  const xml =
    '<Signature xmlns="' +
    ds +
    '"><SignedInfo>' +
    signedInfoBody +
    "</SignedInfo>" +
    "<SignatureValue>" +
    signature +
    "</SignatureValue>" +
    "<KeyInfo><KeyValue><RSAKeyValue><Modulus>" +
    modulus.toString("base64") +
    "</Modulus><Exponent>" +
    exponent.toString("base64") +
    "</Exponent></RSAKeyValue></KeyValue>" +
    "<X509Data><X509Certificate>" +
    certificate.toString("base64") +
    "</X509Certificate></X509Data></KeyInfo>" +
    '<Object><SigningCertificate xmlns="http://uri.etsi.org/01903/v1.3.2#"><Cert><CertDigest>' +
    '<DigestMethod xmlns="' +
    ds +
    '" Algorithm="' +
    sha512 +
    '"></DigestMethod>' +
    '<DigestValue xmlns="' +
    ds +
    '">' +
    (options.corruptCertificateDigest ? corrupt(certDigest) : certDigest) +
    "</DigestValue></CertDigest></Cert></SigningCertificate></Object></Signature>";
  return zipFixture([
    { name: "mimetype", body: "application/vnd.bdoc-1.0" },
    { name: "document.pdf", body: Uint8Array.from(payload), method: 8 },
    {
      name: "META-INF/signatures0.xml",
      body: options.transformXml?.(xml) ?? xml,
    },
    ...(options.extraFiles ?? []),
  ]);
}
