#!/usr/bin/env python3
import argparse,hashlib,json,re,struct,zipfile
from pathlib import Path
from collections import Counter
from analyze_apk import axml,dex

def main():
    ap=argparse.ArgumentParser();ap.add_argument('apk',type=Path);ap.add_argument('--out',type=Path,required=True);ap.add_argument('--extract',type=Path);a=ap.parse_args()
    a.out.mkdir(parents=True,exist_ok=True); raw=a.apk.read_bytes();z=zipfile.ZipFile(a.apk)
    inventory=[{'path':e.filename,'size':e.file_size,'sha256':hashlib.sha256(z.read(e)).hexdigest()} for e in z.infolist() if not e.is_dir()]
    report={'apk_sha256':hashlib.sha256(raw).hexdigest(),'bytes':len(raw),'entries':len(z.infolist()),'manifest':axml(z.read('AndroidManifest.xml')),'extensions':dict(Counter(Path(e['path']).suffix for e in inventory)),'native_libraries':[],'dex':[],'pages':[],'network':[],'storage':[],'framework':'Capacitor + HTML/CSS/JavaScript, statically discovered','android_runtime':'NOT EXECUTED: no device or emulator connected'}
    for e in inventory:
        name=e['path'];data=z.read(name)
        if name.endswith('.so'):
            bits=data[4]*32; endian='<' if data[5]==1 else '>';machine=struct.unpack_from(endian+'H',data,18)[0]
            report['native_libraries'].append({'path':name,'elf_class':data[4],'machine':machine,'strings':[s.decode('ascii','replace') for s in re.findall(rb'[ -~]{8,}',data) if b'JNI_OnLoad' in s or b'Java_' in s][:30]})
        if name.endswith('.dex'):
            d=dex(data);classes=d['classes'];report['dex'].append({'path':name,'class_count':len(classes),'app_classes':[c for c in classes if c.startswith(('Lcom/emptybox','Lio/ionic/backgroundrunner','Lcom/capacitorjs/plugins'))]})
        if name.startswith('assets/public/'):
            rel=name[14:]
            if a.extract:
                target=a.extract/rel;assert target.resolve().is_relative_to(a.extract.resolve());target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
            if Path(name).suffix in ['.html','.js','.css']:
                s=data.decode('utf-8-sig')
                if name.endswith('.html'):
                    report['pages'].append({'path':name,'title':re.findall(r'<title>(.*?)</title>',s),'ids':re.findall(r'\bid="([^"]+)"',s),'links':re.findall(r'href="([^"]+)"',s),'native_refs':list(set(re.findall(r'(?:Android\w+|Capacitor)[.\w]*',s)))})
                for n,line in enumerate(s.splitlines(),1):
                    if re.search(r'https?://|fetch[(]|FormData|Authorization',line):
                        if len(line)>1600: continue
                        safe=re.sub(r'sk-[A-Za-z0-9_-]{16,}','[REDACTED]',line)
                        report['network'].append({'file':name,'line':n,'code':safe.strip()})
                    if re.search(r'KEY\s*=|indexedDB.open|localStorage[.]',line) and len(line)<1200:
                        report['storage'].append({'file':name,'line':n,'code':line.strip()})
    (a.out/'apk-evidence.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    (a.out/'asset-inventory.json').write_text(json.dumps(inventory,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({'sha256':report['apk_sha256'],'pages':len(report['pages']),'native_libraries':len(report['native_libraries']),'manifest':report['manifest'][:8],'classes':sum(e['class_count'] for e in report['dex'])},ensure_ascii=True,indent=2))

if __name__=='__main__':main()
