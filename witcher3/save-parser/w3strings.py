#!/usr/bin/env python3
"""Read/write Witcher 3 .w3strings (localisation) files -- versions 162 (mods, v1.32 tools) and 164 (v5.01).

Format (verified against the game's own files and a mod's files):
  "RTSW"  u32 version  u16 key_hi
  cint n,  n * {u32 id ^ K, u32 byte_offset, u32 byte_length}       string table
  cint m,  m * {u32 key_hash, u32 id ^ K}                            hash table (string-key -> id)
  cint size, size bytes                                               UTF-8 text, each string + 0x00
  u16 key_lo
cint = RED compressed int (b0: 0x80 sign, 0x40 more, 6 value bits; then 0x80 more, 7 value bits).
key = key_hi << 16 | key_lo identifies the language; K (id key) per language is in LANG_KEYS
(derived by matching each file's hash table against the unencrypted cn.w3strings).
Text bytes of a string with byte length L are XORed with
  ((L + 1) * rotl16(Kx, i % 16)) & 0xFF,   Kx = (K >> 8) & 0xFFFF,  i = byte index.
Files with key 0 (cn, ar, br, kr, tr, ua, esmx in v5.01) are not encrypted at all.
key_hash = Java-style hash (h = h*31 + byte) of the lower-cased key name, e.g. "item_name_dwimeryte_ingot".

    python3 w3strings.py dump <file.w3strings>        # id <TAB> text
"""
import struct, sys

LANG_KEYS = {  # language: (file key, id key K)
    'cz': (0x24987354, 0x21793217), 'de': (0x75886138, 0x42791159), 'en': (0x43975139, 0x79321793),
    'es': (0x18796651, 0x42387566), 'fr': (0x23863176, 0x75921975), 'hu': (0x42378932, 0x67823218),
    'it': (0x45931894, 0x12375973), 'jp': (0x54834893, 0x59825646), 'pl': (0x83496237, 0x73946816),
    'ru': (0x63481486, 0x42386347), 'zh': (0x18632176, 0x16875467),
}
ID_KEY_BY_FILE_KEY = {fk: k for fk, k in LANG_KEYS.values()}
ID_KEY_BY_FILE_KEY[0] = 0


def read_cint(d, p):
    b = d[p]; p += 1
    v, sh, neg = b & 0x3F, 6, b & 0x80
    if b & 0x40:
        while True:
            b = d[p]; p += 1
            v |= (b & 0x7F) << sh; sh += 7
            if not b & 0x80: break
    return (-v if neg else v), p


def write_cint(v):
    assert v >= 0
    out = bytearray([v & 0x3F]); v >>= 6
    if v:
        out[0] |= 0x40
        while v:
            b = v & 0x7F; v >>= 7
            out.append(b | (0x80 if v else 0))
    return bytes(out)


def key_hash(name):
    h = 0
    for b in name.lower().encode('utf-8'):
        h = (h * 31 + b) & 0xFFFFFFFF
    return h


def _xor(data, length, K):
    if not K:
        return bytes(data)
    kx = (K >> 8) & 0xFFFF
    rot = [((kx << i) | (kx >> (16 - i))) & 0xFF if i else kx & 0xFF for i in range(16)]
    m = length + 1
    return bytes(b ^ ((m * rot[i & 15]) & 0xFF) for i, b in enumerate(data))


class W3Strings:
    """entries: list of [id, offset, length] (order as in file), hashes: list of [hash, id],
    texts: {id: str}. Offsets are kept so a re-encode reproduces the original layout."""

    @classmethod
    def load(cls, path):
        self = cls()
        d = open(path, 'rb').read()
        if d[:4] != b'RTSW':
            raise ValueError('not a w3strings file')
        self.version = struct.unpack_from('<I', d, 4)[0]
        key_hi = struct.unpack_from('<H', d, 8)[0]
        key_lo = struct.unpack_from('<H', d, len(d) - 2)[0]
        self.file_key = key_hi << 16 | key_lo
        if self.file_key not in ID_KEY_BY_FILE_KEY:
            raise ValueError(f'unknown language key 0x{self.file_key:08x}')
        K = self.id_key = ID_KEY_BY_FILE_KEY[self.file_key]
        p = 10
        n, p = read_cint(d, p)
        self.entries = [list(struct.unpack_from('<III', d, p + 12 * i)) for i in range(n)]; p += 12 * n
        m, p = read_cint(d, p)
        self.hashes = [list(struct.unpack_from('<II', d, p + 8 * i)) for i in range(m)]; p += 8 * m
        size, p = read_cint(d, p)
        data = d[p:p + size]
        if p + size + 2 != len(d):
            raise ValueError('size mismatch')
        for e in self.entries: e[0] ^= K
        for h in self.hashes: h[1] ^= K
        self.texts = {}
        for i, o, l in self.entries:
            if data[o + l] != 0:
                raise ValueError(f'string {i} not zero-terminated')
            self.texts[i] = _xor(data[o:o + l], l, K).decode('utf-8')
        return self

    def save_bytes(self, file_key=None):
        """Encode. Strings are placed in the order of their previous offsets (layout preserved)."""
        file_key = self.file_key if file_key is None else file_key
        K = ID_KEY_BY_FILE_KEY[file_key]
        order = sorted(self.entries, key=lambda e: e[1])
        data, new = bytearray(), {}
        for i, _o, _l in order:
            raw = self.texts[i].encode('utf-8')
            new[i] = (len(data), len(raw))
            data += _xor(raw, len(raw), K) + b'\0'
        out = bytearray(b'RTSW') + struct.pack('<IH', self.version, file_key >> 16)
        out += write_cint(len(self.entries))
        for i, _o, _l in self.entries:
            out += struct.pack('<III', i ^ K, *new[i])
        out += write_cint(len(self.hashes))
        for h, i in self.hashes:
            out += struct.pack('<II', h, i ^ K)
        out += write_cint(len(data)) + data + struct.pack('<H', file_key & 0xFFFF)
        return bytes(out)


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == 'dump':
        w = W3Strings.load(sys.argv[2])
        for i, _o, _l in sorted(w.entries):
            print(f'{i}\t{w.texts[i]!r}')
    else:
        print(__doc__)
