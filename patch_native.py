#!/usr/bin/env python3
"""Apply version-checked native fixes to a separate local SphereView RPL copy."""
import argparse
import json
from pathlib import Path
import struct
import zlib

ELF = struct.Struct(">16sHHIIIIIHHHHHH")
SECTION = struct.Struct(">10I")
ROOT = Path(__file__).resolve().parent


def patch_table():
    data = json.loads((ROOT / "payload/native-fixes.json").read_text())
    if data.get("version") != 1:
        raise ValueError("Unsupported native patch table")
    return data["patches"]


def patch(source):
    header = ELF.unpack_from(source)
    if header[0][:6] != b"\x7fELF\x01\x02" or header[2] != 20 or header[-3] != SECTION.size:
        raise ValueError("Expected a big-endian PowerPC RPL")
    sections = [SECTION.unpack_from(source, header[6] + i * SECTION.size) for i in range(header[-2])]

    def unpack(section):
        data = source[section[4]:section[4] + section[5]]
        return zlib.decompress(data[4:]) if section[2] & 0x08000000 else data

    names = unpack(sections[header[-1]])
    index, text = next((i, s) for i, s in enumerate(sections)
                       if names[s[0]:].split(b"\0", 1)[0] == b".text")
    code = bytearray(unpack(text))
    checksums = sections[-2]
    if checksums[1] != 0x80000003 or checksums[2] & 0x08000000:
        raise ValueError("Unsupported RPL checksum table")
    checksum_offset = checksums[4] + index * 4
    if struct.unpack_from(">I", source, checksum_offset)[0] != zlib.crc32(code):
        raise ValueError("RPL text checksum mismatch")
    recognized = set()
    for entry in patch_table():
        original = struct.pack(">" + "I" * len(entry["original"]), *entry["original"])
        replacement = struct.pack(">" + "I" * len(entry["replacement"]), *entry["replacement"])
        if len(original) != len(replacement):
            raise ValueError("Native patch changes code size")
        offset = entry["offset"]
        current = code[offset:offset + len(original)]
        if current not in (original, replacement):
            continue
        address = text[3] + offset
        for section in sections:
            if section[1] == 4 and section[7] == index:
                if any(address <= target < address + len(original)
                       for target, _, _ in struct.iter_unpack(">IIi", unpack(section))):
                    raise ValueError("Native patch overlaps an RPL relocation")
        code[offset:offset + len(original)] = replacement
        recognized.add(entry["name"])
    if recognized != {"sprite image references", "instant camera alignment"}:
        raise ValueError("SphereView version signatures were not fully recognized")
    result = bytearray(source)
    payload = struct.pack(">I", len(code)) + zlib.compress(code, 9) if text[2] & 0x08000000 else code
    offset, size = text[4:6]
    if len(payload) <= size:
        result[offset:offset + size] = payload + bytes(size - len(payload))
    else:
        # The virtual code size stays fixed; place a larger compressed stream
        # after the existing sections without relocating any other section.
        offset = (len(result) + 63) & ~63
        result.extend(bytes(offset - len(result)))
        result.extend(payload)
        struct.pack_into(">I", result, header[6] + index * SECTION.size + 16, offset)
    struct.pack_into(">I", result, header[6] + index * SECTION.size + 20, len(payload))
    struct.pack_into(">I", result, checksum_offset, zlib.crc32(code))
    return bytes(result)


def c_table():
    print("static const struct WsuNativePatch wsuNativePatches[] = {")
    for row in patch_table():
        print(f'    {{"{row["name"]}", 0x{row["offset"]:x}, {len(row["original"])},')
        for field in ("original", "replacement"):
            print("        {" + ", ".join(f"0x{word:08x}" for word in row[field]) + "},")
        print("    },")
    print("};")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?")
    parser.add_argument("destination", type=Path, nargs="?")
    parser.add_argument("--c-table", action="store_true")
    args = parser.parse_args()
    if args.c_table:
        c_table()
    elif args.source and args.destination:
        result = patch(args.source.read_bytes())
        with args.destination.open("xb") as output:
            output.write(result)
    else:
        parser.error("provide source and destination, or --c-table")
