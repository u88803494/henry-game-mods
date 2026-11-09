/**
 * Reader for TROY's `.save` files (ESF / CAAB format), ported from esf_parser.py.
 *
 *     import { parseSaveFile } from "./esf.ts";
 *     const root = await parseSaveFile("mysave.save");
 *
 * The tree comes back as plain objects: a record node is
 * `{_r: name, _v: version, _g: [[child, ...], ...]}` and everything else is a
 * native value. Same shape as the Python version, so the two can be compared
 * field by field.
 *
 * Format notes (ESF / CAAB)
 * -------------------------
 * - 16-byte header (`CA AB 00 00` magic, unknown u32, timestamp, string-table
 *   offset), then the node tree, then three string tables (record names,
 *   UTF-16 strings, ASCII strings).
 * - The root record's last child is a `COMPRESSED_DATA` node holding the whole
 *   rest of the save as an LZMA1-compressed inner ESF. `parseEsf` unwraps it.
 * - CAULEB128 is MSB-first, not standard LEB128: `value = value * 128 + (byte
 *   & 0x7f)`, continuing while the high bit is set.
 *
 * Two things differ from the Python original, both deliberate:
 *
 * 1. The tree walk is iterative. Python needed `setrecursionlimit(2_000_000)`
 *    and a 1 GiB thread stack for these files; V8's stack is ~1 MB and cannot
 *    be raised anywhere near that, so recursion is not an option here.
 * 2. LZMA1 is decompressed by piping to the `xz` CLI. Deno has gzip/deflate/
 *    brotli/zstd built in but no LZMA, and shelling out beats pulling in a
 *    native npm module for one call per save.
 */

// Node type markers.
const BOOL = 0x01, I8 = 0x02, I16 = 0x03, I32 = 0x04, I64 = 0x05;
const U8 = 0x06, U16 = 0x07, U32 = 0x08, U64 = 0x09;
const F32 = 0x0a, F64 = 0x0b, COORD_2D = 0x0c, COORD_3D = 0x0d;
const UTF16 = 0x0e, ASCII = 0x0f, ANGLE = 0x10;
const BOOL_TRUE = 0x12, BOOL_FALSE = 0x13;
const U32_ZERO = 0x14, U32_ONE = 0x15, U32_BYTE = 0x16, U32_16BIT = 0x17, U32_24BIT = 0x18;
const I32_ZERO = 0x19, I32_BYTE = 0x1a, I32_16BIT = 0x1b, I32_24BIT = 0x1c, F32_ZERO = 0x1d;
const UNKNOWN_21 = 0x21, UNKNOWN_23 = 0x23, UNKNOWN_24 = 0x24, UNKNOWN_25 = 0x25, UNKNOWN_26 = 0x26;
const BOOL_ARRAY = 0x41, I8_ARRAY = 0x42, I16_ARRAY = 0x43, I32_ARRAY = 0x44, I64_ARRAY = 0x45;
const U8_ARRAY = 0x46, U16_ARRAY = 0x47, U32_ARRAY = 0x48, U64_ARRAY = 0x49;
const F32_ARRAY = 0x4a, F64_ARRAY = 0x4b, COORD_2D_ARRAY = 0x4c, COORD_3D_ARRAY = 0x4d;
const UTF16_ARRAY = 0x4e, ASCII_ARRAY = 0x4f, ANGLE_ARRAY = 0x50;
const U32_BYTE_ARRAY = 0x56, U32_16BIT_ARRAY = 0x57, U32_24BIT_ARRAY = 0x58;
const I32_BYTE_ARRAY = 0x5a, I32_16BIT_ARRAY = 0x5b, I32_24BIT_ARRAY = 0x5c;

// Record-header bits, taken from the high byte that introduces every node.
const IS_RECORD_NODE = 0x80, HAS_NESTED_BLOCKS = 0x40, HAS_NON_OPTIMIZED_INFO = 0x20;

/** A record node: a name, a version, and one or more groups of children. */
export interface RecordNode {
  _r: string;
  _v: number;
  _g: EsfNode[][];
}

/**
 * Map positions are tagged objects rather than `[x, y]` arrays on purpose: the
 * report layer identifies a position by "this child is a 2D coordinate", and a
 * bare array of two numbers is indistinguishable from an I32_ARRAY of length 2.
 */
export interface Coord2 {
  x: number;
  y: number;
}

export interface Coord3 {
  x: number;
  y: number;
  z: number;
}

/** Node types whose meaning is still unknown; kept so the byte count adds up. */
export interface Opaque {
  _u: "u21" | "u23" | "u24" | "u25" | "u26";
  value?: number;
  bytes?: Uint8Array;
}

export type EsfNode =
  | number
  | string
  | boolean
  | Coord2
  | Coord3
  | Uint8Array
  | number[]
  | string[]
  | boolean[]
  | Coord2[]
  | Coord3[]
  | Opaque
  | RecordNode;

export function isRecord(node: EsfNode | undefined): node is RecordNode {
  return typeof node === "object" && node !== null && "_r" in node;
}

export function isCoord2(node: EsfNode | undefined): node is Coord2 {
  return typeof node === "object" && node !== null && "x" in node && "y" in node &&
    !("z" in node);
}

/**
 * Whether a value came out of an integer node.
 *
 * Python could ask `isinstance(v, int)`; JavaScript has one number type, so a
 * float that happens to hold a whole number also passes here. Only three call
 * sites care (the turn number, the faction id, and the resource amounts, the
 * last of which is additionally anchored on a POOLED_RESOURCE_FACTOR sibling),
 * and all three were cross-checked against the Python output for this campaign
 * before this was accepted as good enough.
 */
export function isInt(value: EsfNode | undefined): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

/** Every child of a record node, flattened across its groups, in order. */
export function children(node: EsfNode | undefined): EsfNode[] {
  if (!isRecord(node)) return [];
  const out: EsfNode[] = [];
  for (const group of node._g) out.push(...group);
  return out;
}

/**
 * Pre-order depth-first walk over the whole tree, iteratively.
 *
 * Order matters and is the same as the Python `find_all`: parent before child,
 * children left to right. `player_faction` picks the *first* match, so getting
 * this backwards silently selects a different faction.
 */
export function walk(root: EsfNode, visit: (node: EsfNode) => void): void {
  const stack: EsfNode[] = [root];
  while (stack.length > 0) {
    const node = stack.pop()!;
    visit(node);
    if (!isRecord(node)) continue;
    // Pushed in reverse so the leftmost child is popped first.
    for (let g = node._g.length - 1; g >= 0; g--) {
      const group = node._g[g];
      for (let i = group.length - 1; i >= 0; i--) stack.push(group[i]);
    }
  }
}

/** Every descendant record with this name, parents before children. */
export function findAll(root: EsfNode, record: string): RecordNode[] {
  const out: RecordNode[] = [];
  walk(root, (node) => {
    if (isRecord(node) && node._r === record) out.push(node);
  });
  return out;
}

class Reader {
  pos = 0;
  readonly d: Uint8Array;
  private readonly view: DataView;

  constructor(data: Uint8Array, pos = 0) {
    this.d = data;
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    this.pos = pos;
  }

  u8(): number {
    return this.d[this.pos++];
  }
  i8(): number {
    const v = this.view.getInt8(this.pos);
    this.pos += 1;
    return v;
  }
  u16(): number {
    const v = this.view.getUint16(this.pos, true);
    this.pos += 2;
    return v;
  }
  i16(): number {
    const v = this.view.getInt16(this.pos, true);
    this.pos += 2;
    return v;
  }
  // The 24-bit optimized ints are stored MOST significant byte first, unlike
  // every other integer in this format (the 8- and 16-bit variants are
  // little-endian; verified on a real save: 16-bit needs two bytes in 100% of
  // 338,219 nodes read little-endian, versus 97.6% big-endian).
  //
  // Evidence for this direction, from the same save:
  //   - all 64 I32_24BIT nodes land inside 32768..131071 when read big-endian --
  //     exactly the range that cannot fit in I32_16BIT and therefore justifies
  //     the wider marker. Read little-endian only 2 of 64 do, and the low byte
  //     is *only ever* 0x00 or 0x01, which no genuine little-endian value
  //     distribution produces.
  //   - those values include 64000, 70000, 99999 and 100000 -- obviously
  //     hand-authored game numbers. Little-endian turns them into -6322687 and
  //     friends.
  //   - all 44,388 U32_24BIT nodes need more than 16 bits when read big-endian;
  //     180 of them do not when read little-endian.
  //
  // Reading these little-endian is what made troy_food and troy_wood come back
  // as millions (and often negative, below the pool's own minimum of 0) on the
  // turns where the stockpile happened to exceed 32767.
  u24(): number {
    const p = this.pos;
    this.pos += 3;
    return (this.d[p] << 16) | (this.d[p + 1] << 8) | this.d[p + 2];
  }
  i24(): number {
    const v = this.u24();
    return v & 0x800000 ? v - 0x1000000 : v;
  }
  u32(): number {
    const v = this.view.getUint32(this.pos, true);
    this.pos += 4;
    return v;
  }
  i32(): number {
    const v = this.view.getInt32(this.pos, true);
    this.pos += 4;
    return v;
  }
  // 64-bit values are narrowed to double. Nothing this tool reads is anywhere
  // near 2^53, and returning BigInt would make every arithmetic site special.
  u64(): number {
    const v = this.view.getBigUint64(this.pos, true);
    this.pos += 8;
    return Number(v);
  }
  i64(): number {
    const v = this.view.getBigInt64(this.pos, true);
    this.pos += 8;
    return Number(v);
  }
  f32(): number {
    const v = this.view.getFloat32(this.pos, true);
    this.pos += 4;
    return v;
  }
  f64(): number {
    const v = this.view.getFloat64(this.pos, true);
    this.pos += 8;
    return v;
  }
  bytes(n: number): Uint8Array {
    const v = this.d.subarray(this.pos, this.pos + n);
    this.pos += n;
    return v;
  }
  boolean(): boolean {
    return this.u8() !== 0;
  }
  // Multiplication rather than `<< 7`: block sizes in a 39 MB save stay well
  // inside 2^53 but not necessarily inside the 32-bit window `<<` truncates to.
  cauleb128(): number {
    let value = 0;
    let byte = this.u8();
    while (byte & 0x80) {
      value = value * 128 + (byte & 0x7f);
      byte = this.u8();
    }
    return value * 128 + (byte & 0x7f);
  }
}

interface StringTables {
  recordNames: string[];
  ascii: Map<number, string>;
  utf16: Map<number, string>;
}

/** One record node mid-construction, standing in for a Python call frame. */
interface Frame {
  name: string;
  version: number;
  groupCount: number;
  hasNested: boolean;
  blockEnd: number;
  groups: EsfNode[][];
  /** The group currently being filled, or null when between groups. */
  items: EsfNode[] | null;
  entryEnd: number;
}

function openRecord(r: Reader, isRoot: boolean, recordNames: string[]): Frame {
  const marker = r.u8();
  if (!(marker & IS_RECORD_NODE)) {
    throw new Error(`expected a record node at ${r.pos - 1}, got marker 0x${marker.toString(16)}`);
  }

  let name: string;
  let version: number;
  if (marker & HAS_NON_OPTIMIZED_INFO || isRoot) {
    const nameIndex = r.u16();
    version = r.u8();
    name = recordNames[nameIndex];
  } else {
    version = (marker & 0x1e) >> 1;
    name = recordNames[((marker & 1) << 8) + r.u8()];
  }

  // Read in this order and only then take `r.pos`: the block size is measured
  // from after the group count, and in JS `r.pos + r.cauleb128()` would capture
  // the stale position before the call advanced it.
  const blockSize = r.cauleb128();
  const hasNested = (marker & HAS_NESTED_BLOCKS) !== 0;
  const groupCount = hasNested ? r.cauleb128() : 1;
  const blockEnd = r.pos + blockSize;

  return { name, version, groupCount, hasNested, blockEnd, groups: [], items: null, entryEnd: 0 };
}

function readTree(r: Reader, tables: StringTables): RecordNode {
  const stack: Frame[] = [openRecord(r, true, tables.recordNames)];
  let root: RecordNode | undefined;

  while (stack.length > 0) {
    const frame = stack[stack.length - 1];

    // Between groups: either the record is finished, or the next group starts.
    if (frame.items === null) {
      if (frame.groups.length === frame.groupCount) {
        if (r.pos !== frame.blockEnd) {
          throw new Error(`block size mismatch at ${r.pos} != ${frame.blockEnd} in ${frame.name}`);
        }
        const node: RecordNode = { _r: frame.name, _v: frame.version, _g: frame.groups };
        stack.pop();
        const parent = stack[stack.length - 1];
        if (parent) parent.items!.push(node);
        else root = node;
        continue;
      }
      if (frame.hasNested) {
        const entrySize = r.cauleb128();
        frame.entryEnd = r.pos + entrySize;
      } else {
        frame.entryEnd = frame.blockEnd;
      }
      frame.items = [];
      continue;
    }

    if (r.pos < frame.entryEnd) {
      if (r.d[r.pos] & IS_RECORD_NODE) {
        stack.push(openRecord(r, false, tables.recordNames));
      } else {
        frame.items.push(readPrimitive(r, tables));
      }
      continue;
    }

    if (r.pos !== frame.entryEnd) {
      throw new Error(`entry size mismatch at ${r.pos} != ${frame.entryEnd} in ${frame.name}`);
    }
    frame.groups.push(frame.items);
    frame.items = null;
  }

  return root!;
}

function lookup(table: Map<number, string>, index: number, kind: string): string {
  const value = table.get(index);
  if (value === undefined) throw new Error(`no ${kind} string at index ${index}`);
  return value;
}

/** Read one non-record node. `until` collects a length-delimited array. */
function readPrimitive(r: Reader, tables: StringTables): EsfNode {
  const start = r.pos;
  const type = r.u8();

  const array = <T>(read: () => T): T[] => {
    const size = r.cauleb128();
    const end = r.pos + size;
    const out: T[] = [];
    while (r.pos < end) out.push(read());
    return out;
  };

  switch (type) {
    case BOOL:
      return r.boolean();
    case I8:
      return r.i8();
    case I16:
      return r.i16();
    case I32:
      return r.i32();
    case I64:
      return r.i64();
    case U8:
      return r.u8();
    case U16:
      return r.u16();
    case U32:
      return r.u32();
    case U64:
      return r.u64();
    case F32:
      return r.f32();
    case F64:
      return r.f64();
    case COORD_2D:
      return { x: r.f32(), y: r.f32() };
    case COORD_3D:
      return { x: r.f32(), y: r.f32(), z: r.f32() };
    case UTF16:
      return lookup(tables.utf16, r.u32(), "utf16");
    case ASCII:
      return lookup(tables.ascii, r.u32(), "ascii");
    case ANGLE:
      return r.i16();
    case BOOL_TRUE:
      return true;
    case BOOL_FALSE:
      return false;
    case U32_ZERO:
      return 0;
    case U32_ONE:
      return 1;
    case U32_BYTE:
      return r.u8();
    case U32_16BIT:
      return r.u16();
    case U32_24BIT:
      return r.u24();
    case I32_ZERO:
      return 0;
    case I32_BYTE:
      return r.i8();
    case I32_16BIT:
      return r.i16();
    case I32_24BIT:
      return r.i24();
    case F32_ZERO:
      return 0.0;

    case UNKNOWN_21:
      return { _u: "u21", value: r.u32() };
    case UNKNOWN_23:
      return { _u: "u23", value: r.u8() };
    case UNKNOWN_24:
      return { _u: "u24", value: r.u16() };
    case UNKNOWN_25:
      return { _u: "u25", value: r.u32() };
    case UNKNOWN_26: {
      // Length is self-describing only when the first byte is a non-zero
      // multiple of 8; otherwise the payload is a fixed 7 bytes. A trailing
      // 0x9C is part of the node when present, so peek and rewind if not.
      const first = r.u8();
      const body = first % 8 === 0 && first !== 0 ? r.bytes(first) : r.bytes(7);
      const data = new Uint8Array(1 + body.length);
      data[0] = first;
      data.set(body, 1);
      const savePos = r.pos;
      if (r.u8() !== 0x9c) r.pos = savePos;
      return { _u: "u26", bytes: data };
    }

    case BOOL_ARRAY:
      return array(() => r.boolean());
    case I8_ARRAY: {
      // Matches Python's `list(r.bytes(size))`, which yields unsigned bytes.
      const size = r.cauleb128();
      return Array.from(r.bytes(size));
    }
    case U8_ARRAY: {
      const size = r.cauleb128();
      return r.bytes(size);
    }
    case I16_ARRAY:
    case ANGLE_ARRAY:
      return array(() => r.i16());
    case U16_ARRAY:
      return array(() => r.u16());
    case I32_ARRAY:
      return array(() => r.i32());
    case U32_ARRAY:
      return array(() => r.u32());
    case I64_ARRAY:
      return array(() => r.i64());
    case U64_ARRAY:
      return array(() => r.u64());
    case F32_ARRAY:
      return array(() => r.f32());
    case F64_ARRAY:
      return array(() => r.f64());
    case COORD_2D_ARRAY:
      return array(() => ({ x: r.f32(), y: r.f32() }));
    case COORD_3D_ARRAY:
      return array(() => ({ x: r.f32(), y: r.f32(), z: r.f32() }));
    case UTF16_ARRAY:
      return array(() => lookup(tables.utf16, r.u32(), "utf16"));
    case ASCII_ARRAY:
      return array(() => lookup(tables.ascii, r.u32(), "ascii"));
    case U32_BYTE_ARRAY:
      return array(() => r.u8());
    case U32_16BIT_ARRAY:
      return array(() => r.u16());
    case U32_24BIT_ARRAY:
      return array(() => r.u24());
    case I32_BYTE_ARRAY:
      return array(() => r.i8());
    case I32_16BIT_ARRAY:
      return array(() => r.i16());
    case I32_24BIT_ARRAY:
      return array(() => r.i24());
  }

  throw new Error(`unknown node type marker 0x${type.toString(16)} at pos ${start}`);
}

function readStringTables(d: Uint8Array, offset: number): StringTables {
  const view = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const utf8 = new TextDecoder("utf-8");
  const utf16le = new TextDecoder("utf-16le");
  let p = offset;

  const recordNames: string[] = [];
  const nameCount = view.getUint16(p, true);
  p += 2;
  for (let i = 0; i < nameCount; i++) {
    const length = view.getUint16(p, true);
    p += 2;
    recordNames.push(utf8.decode(d.subarray(p, p + length)));
    p += length;
  }

  // Both string tables store their own index, so they are maps rather than
  // arrays -- the indices are assigned by the writer and need not be dense.
  const utf16 = new Map<number, string>();
  let count = view.getUint32(p, true);
  p += 4;
  for (let i = 0; i < count; i++) {
    const chars = view.getUint16(p, true);
    p += 2;
    const text = utf16le.decode(d.subarray(p, p + chars * 2));
    p += chars * 2;
    utf16.set(view.getUint32(p, true), text);
    p += 4;
  }

  const ascii = new Map<number, string>();
  count = view.getUint32(p, true);
  p += 4;
  for (let i = 0; i < count; i++) {
    const length = view.getUint16(p, true);
    p += 2;
    const text = utf8.decode(d.subarray(p, p + length));
    p += length;
    ascii.set(view.getUint32(p, true), text);
    p += 4;
  }

  if (p !== d.length) {
    console.error(`WARNING: string tables ended at ${p}, file length ${d.length}`);
  }
  return { recordNames, ascii, utf16 };
}

/**
 * Rebuild an LZMA_ALONE stream and hand it to `xz`.
 *
 * The save stores the 5-byte LZMA1 header (properties byte + dictionary size)
 * and the uncompressed length separately, in a 32-bit field. LZMA_ALONE wants
 * props(5) + length(8, LE) + raw body, so the length is widened here.
 *
 * stdin is written concurrently with reading stdout: an 8 MB payload is far
 * larger than the pipe buffer, so writing it all before draining stdout
 * deadlocks both processes.
 */
async function lzmaDecompress(props: Uint8Array, uncompressedSize: number, body: Uint8Array) {
  const stream = new Uint8Array(13 + body.length);
  stream.set(props, 0);
  new DataView(stream.buffer).setBigUint64(5, BigInt(uncompressedSize), true);
  stream.set(body, 13);

  let child: Deno.ChildProcess;
  try {
    child = new Deno.Command("xz", {
      args: ["--format=lzma", "--decompress", "--stdout"],
      stdin: "piped",
      stdout: "piped",
      stderr: "piped",
    }).spawn();
  } catch (cause) {
    throw new Error("`xz` is required to decompress saves (brew install xz)", { cause });
  }

  const writing = (async () => {
    const writer = child.stdin.getWriter();
    await writer.write(stream);
    await writer.close();
  })();
  const result = await child.output();
  await writing;

  if (!result.success) {
    throw new Error(`xz failed: ${new TextDecoder().decode(result.stderr).trim()}`);
  }
  return result.stdout;
}

/** Parse an ESF blob, unwrapping the compressed inner save if there is one. */
export async function parseEsf(d: Uint8Array, depth = 0, verbose = false): Promise<RecordNode> {
  if (!(d[0] === 0xca && d[1] === 0xab && d[2] === 0x00 && d[3] === 0x00)) {
    throw new Error(`unexpected magic ${Array.from(d.subarray(0, 4)).join(" ")}`);
  }
  const view = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const stringTableOffset = view.getUint32(12, true);

  const tables = readStringTables(d, stringTableOffset);
  const reader = new Reader(d, 16);
  const root = readTree(reader, tables);
  if (reader.pos !== stringTableOffset) {
    throw new Error(`node tree ended at ${reader.pos}, expected ${stringTableOffset}`);
  }
  if (verbose) {
    console.error(
      `  [depth ${depth}] parsed OK: ${d.length} bytes, root=${root._r}, ` +
        `${tables.recordNames.length} record names, ${tables.ascii.size} ascii, ${tables.utf16.size} utf16`,
    );
  }

  const firstGroup = root._g[0] ?? [];
  const last = firstGroup[firstGroup.length - 1];
  if (isRecord(last) && last._r === "COMPRESSED_DATA") {
    const payload = last._g[0];
    const body = payload[0] as Uint8Array;
    const info = payload[1];
    if (!isRecord(info) || info._r !== "COMPRESSED_DATA_INFO") {
      throw new Error("COMPRESSED_DATA without COMPRESSED_DATA_INFO");
    }
    const [size, props] = info._g[0] as [number, Uint8Array];
    if (verbose) {
      console.error(`  [depth ${depth}] COMPRESSED_DATA: ${body.length} -> ${size} bytes, recursing`);
    }
    return parseEsf(await lzmaDecompress(props, size, body), depth + 1, verbose);
  }

  return root;
}

export async function parseSaveFile(path: string, verbose = false): Promise<RecordNode> {
  return parseEsf(await Deno.readFile(path), 0, verbose);
}

if (import.meta.main) {
  const path = Deno.args[0];
  if (!path) {
    console.error("usage: deno run -A esf.ts <path-to-.save>");
    Deno.exit(2);
  }
  const root = await parseSaveFile(path, true);
  console.log(`root=${root._r} v${root._v} groups=${root._g.length}`);
}
