/**
 * Stamps a JPEG with the time it was taken, so photo apps date it by its
 * capture rather than by when it was saved. Canvas JPEGs carry no EXIF, so
 * this adds a minimal EXIF block: the date taken and its UTC offset.
 */

const ASCII = 2;
const LONG = 4;
const UNDEFINED = 7;

interface Entry {
  tag: number;
  type: typeof ASCII | typeof LONG | typeof UNDEFINED;
  /** Bytes for ASCII and UNDEFINED; a number for LONG. */
  value: Uint8Array | number;
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** EXIF's "YYYY:MM:DD HH:MM:SS", in the device's local time. */
function exifDateTime(date: Date) {
  return (
    `${date.getFullYear()}:${pad(date.getMonth() + 1)}:${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

/** The local time's offset from UTC, as "+HH:MM". */
function exifOffset(date: Date) {
  const minutes = -date.getTimezoneOffset();
  const sign = minutes >= 0 ? '+' : '-';
  const abs = Math.abs(minutes);
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** A NUL-terminated ASCII string, as EXIF stores text. */
const ascii = (text: string) => new TextEncoder().encode(`${text}\0`);

const IFD_ENTRY_SIZE = 12;
const ifdSize = (entries: Entry[]) => 2 + entries.length * IFD_ENTRY_SIZE + 4;

/** Values over four bytes live outside the entry, after the IFDs. */
const outOfLine = (entry: Entry) =>
  entry.value instanceof Uint8Array && entry.value.length > 4;

/** Builds a big-endian TIFF structure holding IFD0 and its EXIF sub-IFD. */
function tiff(ifd0: Entry[], exif: Entry[]): Uint8Array {
  const exifOffsetEntry = ifd0.find((entry) => entry.tag === 0x8769)!;
  const ifd0At = 8;
  const exifAt = ifd0At + ifdSize(ifd0);
  let dataAt = exifAt + ifdSize(exif);
  exifOffsetEntry.value = exifAt;

  const data: { at: number; bytes: Uint8Array }[] = [];
  const dataOffsets = new Map<Entry, number>();
  for (const entry of [...ifd0, ...exif]) {
    if (!outOfLine(entry)) continue;
    const bytes = entry.value as Uint8Array;
    dataOffsets.set(entry, dataAt);
    data.push({ at: dataAt, bytes });
    dataAt += bytes.length + (bytes.length % 2); // Word-aligned.
  }

  const out = new Uint8Array(dataAt);
  const view = new DataView(out.buffer);
  out.set([0x4d, 0x4d]); // "MM": big-endian.
  view.setUint16(2, 42);
  view.setUint32(4, ifd0At);

  const writeIfd = (at: number, entries: Entry[]) => {
    view.setUint16(at, entries.length);
    entries.forEach((entry, index) => {
      const p = at + 2 + index * IFD_ENTRY_SIZE;
      view.setUint16(p, entry.tag);
      view.setUint16(p + 2, entry.type);
      if (typeof entry.value === 'number') {
        view.setUint32(p + 4, 1);
        view.setUint32(p + 8, entry.value);
      } else {
        view.setUint32(p + 4, entry.value.length);
        const offset = dataOffsets.get(entry);
        if (offset === undefined) out.set(entry.value, p + 8);
        else view.setUint32(p + 8, offset);
      }
    });
    view.setUint32(at + 2 + entries.length * IFD_ENTRY_SIZE, 0); // No next IFD.
  };
  writeIfd(ifd0At, ifd0);
  writeIfd(exifAt, exif);
  data.forEach(({ at, bytes }) => out.set(bytes, at));
  return out;
}

/** An APP1 segment with EXIF recording when the photo was taken. */
function exifSegment(takenAt: number): Uint8Array<ArrayBuffer> {
  const date = new Date(takenAt);
  const dateTime = ascii(exifDateTime(date));
  const offset = ascii(exifOffset(date));

  // Entries are sorted by tag, as EXIF requires.
  const body = tiff(
    [
      { tag: 0x0132, type: ASCII, value: dateTime }, // DateTime
      { tag: 0x8769, type: LONG, value: 0 }, // ExifIFDPointer, filled in.
    ],
    [
      { tag: 0x9000, type: UNDEFINED, value: ascii('0232').slice(0, 4) }, // ExifVersion
      { tag: 0x9003, type: ASCII, value: dateTime }, // DateTimeOriginal
      { tag: 0x9004, type: ASCII, value: dateTime }, // DateTimeDigitized
      { tag: 0x9010, type: ASCII, value: offset }, // OffsetTime
      { tag: 0x9011, type: ASCII, value: offset }, // OffsetTimeOriginal
      { tag: 0x9012, type: ASCII, value: offset }, // OffsetTimeDigitized
    ],
  );

  const header = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0, 0]); // "Exif\0\0"
  const length = 2 + header.length + body.length;
  const segment = new Uint8Array(2 + length);
  segment.set([0xff, 0xe1, length >> 8, length & 0xff]);
  segment.set(header, 4);
  segment.set(body, 4 + header.length);
  return segment;
}

/**
 * Returns the JPEG with its capture time written into EXIF. Any EXIF it
 * already has is replaced; anything that isn't a JPEG comes back unchanged.
 */
export async function stampTakenAt(blob: Blob, takenAt: number): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return blob;

  // Keep every segment except an existing EXIF APP1, up to the image data.
  const kept: Uint8Array<ArrayBuffer>[] = [];
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1];
    // Start of scan: the rest is image data.
    if (marker === 0xda) break;
    const end = at + 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
    const isExif =
      marker === 0xe1 &&
      String.fromCharCode(...bytes.subarray(at + 4, at + 8)) === 'Exif';
    if (!isExif) kept.push(bytes.subarray(at, end));
    at = end;
  }

  return new Blob(
    [bytes.subarray(0, 2), exifSegment(takenAt), ...kept, bytes.subarray(at)],
    { type: 'image/jpeg' },
  );
}
