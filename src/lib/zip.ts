/** Writes plain zip files (stored, not compressed), so the page can hand out downloads without a library. */
export interface Entry { name: string; data: string | Uint8Array }

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (TABLE[(c ^ b) & 255] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Little-endian fields: [value, bytes]. */
function record(fields: readonly (readonly [value: number, bytes: 2 | 4])[]): Uint8Array<ArrayBuffer> {
  const out = new DataView(new ArrayBuffer(fields.reduce((sum, [, size]) => sum + size, 0)));
  let at = 0;
  for (const [value, size] of fields) {
    if (size === 2) out.setUint16(at, value, true);
    else out.setUint32(at, value, true);
    at += size;
  }
  return new Uint8Array(out.buffer);
}

export function zip(entries: readonly Entry[], when: Date): Blob {
  const text = new TextEncoder();
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const files: BlobPart[] = [], index: BlobPart[] = [];
  let offset = 0, indexSize = 0;
  for (const { name, data } of entries) {
    const path = text.encode(name), body = Uint8Array.from(typeof data === 'string' ? text.encode(data) : data);
    // version, flags (names are UTF-8), method, time, date, checksum, sizes, name length, extra length
    const common = [[20, 2], [0x0800, 2], [0, 2], [time, 2], [date, 2], [crc32(body), 4], [body.length, 4], [body.length, 4], [path.length, 2], [0, 2]] as const;
    const head = record([[0x04034b50, 4], ...common]);
    const entry = record([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]);
    files.push(head, path, body);
    index.push(entry, path);
    offset += head.length + path.length + body.length;
    indexSize += entry.length + path.length;
  }
  const end = record([[0x06054b50, 4], [0, 2], [0, 2], [entries.length, 2], [entries.length, 2], [indexSize, 4], [offset, 4], [0, 2]]);
  return new Blob([...files, ...index, end], { type: 'application/zip' });
}
