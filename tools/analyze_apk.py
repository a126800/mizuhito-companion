#!/usr/bin/env python3
"""Read an APK without executing it; emit reproducible framework/bridge evidence."""
import argparse, hashlib, json, re, struct, zipfile
from collections import Counter
from pathlib import Path

def u32(b, o): return struct.unpack_from('<I', b, o)[0]
def leb(b, o):
    n = shift = 0
    while True:
        v = b[o]; o += 1; n |= (v & 127) << shift
        if v < 128: return n, o
        shift += 7

def axml(b):
    strings, nodes = [], []
    o = 8
    while o + 8 <= len(b):
        typ, head, size = struct.unpack_from('<HHI', b, o)
        if size < 8 or o + size > len(b): raise ValueError('Invalid AXML chunk')
        if typ == 1:
            count, _, flags, start, _ = struct.unpack_from('<IIIII', b, o+8)
            for i in range(count):
                p = o + start + u32(b, o+head+i*4)
                if flags & 256:
                    def length8(p):
                        v = b[p]; p += 1
                        if v & 128: v = ((v & 127) << 8) | b[p]; p += 1
                        return v, p
                    _, p = length8(p); length, p = length8(p)
                    strings.append(b[p:p+length].decode('utf-8', 'replace'))
                else:
                    length = struct.unpack_from('<H', b, p)[0]; p += 2
                    if length & 32768:
                        length = ((length & 32767) << 16) | struct.unpack_from('<H', b, p)[0]; p += 2
                    strings.append(b[p:p+length*2].decode('utf-16-le', 'replace'))
        if typ == 0x102:
            ext = o + 16
            name = strings[u32(b, ext+4)]
            attr_start, attr_size, count = struct.unpack_from('<HHH', b, ext+8)
            attrs = {}
            for i in range(count):
                p = ext + attr_start + i*attr_size
                ni, raw = u32(b,p+4), u32(b,p+8)
                data_type, data = b[p+15], u32(b,p+16)
                value = strings[raw] if raw != 0xffffffff else strings[data] if data_type == 3 else bool(data) if data_type == 18 else data
                attrs[strings[ni]] = value
            nodes.append({'tag':name, 'attributes':attrs})
        o += size
    return nodes

def dex(b):
    count, off = u32(b,56), u32(b,60)
    strings=[]
    for i in range(count):
        _, p = leb(b,u32(b,off+4*i))
        end=b.find(b'\0',p); strings.append(b[p:end].decode('utf-8','replace'))
    types=[strings[u32(b,u32(b,68)+4*i)] for i in range(u32(b,64))]
    classes=[types[u32(b,u32(b,100)+32*i)] for i in range(u32(b,96))]
    methods=[]
    for i in range(u32(b,88)):
        ci, pi, ni = struct.unpack_from('<HHI',b,u32(b,92)+8*i)
        methods.append(types[ci]+'->'+strings[ni])
    return {'classes':classes, 'methods':methods, 'strings':strings}

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('apk',type=Path); ap.add_argument('--out',type=Path,default=Path('analysis')); ap.add_argument('--web-out',type=Path)
    args=ap.parse_args(); args.out.mkdir(parents=True,exist_ok=True)
    raw=args.apk.read_bytes(); z=zipfile.ZipFile(args.apk)
    names=z.namelist(); web=[n for n in names if n.startswith('assets/www/') and not n.endswith('/')]
    inv=[{'path':n,'size':z.getinfo(n).file_size,'sha256':hashlib.sha256(z.read(n)).hexdigest()} for n in names if not n.endswith('/')]
    manifest=axml(z.read('AndroidManifest.xml')); d=dex(z.read('classes.dex'))
    report={'apk_sha256':hashlib.sha256(raw).hexdigest(),'apk_bytes':len(raw),'entries':len(names),'manifest':manifest,'dex':d,'native_libraries':[n for n in names if n.endswith('.so')], 'web_files':len(web),'web_bytes':sum(z.getinfo(n).file_size for n in web),'extensions':dict(Counter(Path(n).suffix for n in web)),'bridge_calls':{},'network_evidence':[]}
    for name in web:
        rel=name[len('assets/www/'):]
        if args.web_out:
            target=args.web_out/rel
            if not target.resolve().is_relative_to(args.web_out.resolve()): raise ValueError('Unsafe member path')
            target.parent.mkdir(parents=True,exist_ok=True); target.write_bytes(z.read(name))
        if Path(name).suffix not in ['.js','.html','.css','.json','.webmanifest']: continue
        text=z.read(name).decode('utf-8-sig')
        for line_no,line in enumerate(text.splitlines(),1):
            for obj,method in re.findall(r'\b(Native\w*)\.(\w+)',line):
                key=obj+'.'+method
                report['bridge_calls'].setdefault(key,[]).append({'file':rel,'line':line_no,'code':line.strip()[:800]})
            if re.search(r'https?://|fetch[(]|XMLHttpRequest|WebSocket|NativeAI|NativeHTTP',line):
                report['network_evidence'].append({'file':rel,'line':line_no,'code':line.strip()[:1200]})
    (args.out/'apk-analysis.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    (args.out/'asset-inventory.json').write_text(json.dumps(inv,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({k:v for k,v in report.items() if k not in ['dex','manifest','network_evidence','bridge_calls']},ensure_ascii=True,indent=2))
    print('MANIFEST',json.dumps(manifest,ensure_ascii=True))
    print('BRIDGES',json.dumps(report['bridge_calls'],ensure_ascii=True,indent=2))
    print('NETWORK',json.dumps(report['network_evidence'],ensure_ascii=True,indent=2))

if __name__=='__main__': main()
