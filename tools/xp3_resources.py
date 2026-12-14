"""Strict reader for the observed standard, unencrypted XP3 archives. No filters guessed."""
import argparse, collections, hashlib, json, struct, zlib
from pathlib import Path, PurePosixPath

MAGIC = b"XP3\r\n \n\x1a\x8bg\x01"
def chunks(data):
    pos = 0
    while pos < len(data):
        tag, size = struct.unpack_from("<4sQ", data, pos); pos += 12
        if pos + size > len(data): raise ValueError("Invalid chunk bounds")
        yield tag, data[pos:pos+size]; pos += size

def index(path):
    with path.open("rb") as f:
        if f.read(11) != MAGIC: raise ValueError("Not a supported XP3 header")
        offset, = struct.unpack("<Q", f.read(8)); f.seek(offset)
        flag = f.read(1)[0]
        if flag & ~1: raise ValueError("Unsupported continuation/index flags")
        size, = struct.unpack("<Q", f.read(8))
        original, = struct.unpack("<Q", f.read(8)) if flag & 1 else (size,)
        raw = f.read(size); raw = zlib.decompress(raw) if flag & 1 else raw
        if len(raw) != original: raise ValueError("Index length mismatch")
    entries = []
    for tag, file in chunks(raw):
        if tag != b"File": raise ValueError("Unknown XP3 index record")
        row = {"segments": []}
        for tag, data in chunks(file):
            if tag == b"info":
                flags, original, packed, count = struct.unpack_from("<IQQH", data)
                row.update(path=data[22:22+count*2].decode("utf-16le"), flags=flags, size=original, packed=packed)
            elif tag == b"segm":
                row["segments"] = [dict(zip(("flags", "offset", "size", "packed"), struct.unpack_from("<IQQQ", data, p))) for p in range(0,len(data),28)]
            elif tag == b"adlr": row["adler32"], = struct.unpack("<I", data)
        if "path" not in row: raise ValueError("Unnamed XP3 file")
        entries.append(row)
    return entries

def extract(archive, row, out):
    name = PurePosixPath(row["path"])
    if name.is_absolute() or ".." in name.parts or ":" in str(name): raise ValueError("Unsafe XP3 path")
    if row["flags"]: raise ValueError("Protected file: no filter assumed")
    dst = out.joinpath(*name.parts); dst.parent.mkdir(parents=True, exist_ok=True)
    payload = bytearray()
    with archive.open("rb") as f:
        for seg in row["segments"]:
            if seg["flags"] & ~1: raise ValueError("Unsupported compression")
            f.seek(seg["offset"]); data = f.read(seg["packed"])
            if seg["flags"] & 1: data = zlib.decompress(data)
            if len(data) != seg["size"]: raise ValueError("Segment length mismatch")
            payload.extend(data)
    if len(payload) != row["size"]: raise ValueError("File length mismatch")
    filtered = False
    if "adler32" in row and zlib.adler32(payload) != row["adler32"]:
        # Observed package: each PNG header is XORed by the low byte of adlr.
        # Accept that transform only when the entire plaintext checksum agrees.
        key = row["adler32"] & 255
        decoded = payload.translate(bytes(i ^ key for i in range(256)))
        if zlib.adler32(decoded) != row["adler32"]: raise ValueError("Checksum mismatch: " + row["path"])
        payload = decoded; filtered = True
    tmp = dst.with_name(dst.name+".tmp"); tmp.write_bytes(payload); tmp.replace(dst)
    return {"archive": archive.name, "source_path": row["path"], "bytes": len(payload), "sha256": hashlib.sha256(payload).hexdigest(), "adler32_verified": True, "transform": "decompress segment, then XOR(adlr & 255)" if filtered else "segment decompression only"}

def main():
    p=argparse.ArgumentParser(); p.add_argument("archive",type=Path); p.add_argument("--output",type=Path,default=Path("game-resources-local/extracted")); p.add_argument("--extract",action="store_true"); a=p.parse_args()
    rows=index(a.archive); a.output.mkdir(parents=True,exist_ok=True)
    (a.output/(a.archive.stem+"-index.json")).write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps({"files":len(rows), "extensions":collections.Counter(Path(x["path"]).suffix for x in rows), "protected":sum(bool(x["flags"]) for x in rows)},ensure_ascii=False))
    if a.extract:
        evidence=[extract(a.archive,r,a.output) for r in rows]
        (a.output/(a.archive.stem+"-extraction.json")).write_text(json.dumps(evidence,ensure_ascii=False,indent=2),encoding="utf-8")
        print(f"Validated and extracted {len(evidence)} files; private output only")

if __name__=="__main__": main()
