#!/usr/bin/env python3
import json,re,zipfile
from pathlib import Path
from analyze_apk import axml,dex

def main():
    import argparse
    ap=argparse.ArgumentParser();ap.add_argument('apk',type=Path);a=ap.parse_args()
    root=Path(__file__).resolve().parents[1];out=root/'analysis/v670'
    z=zipfile.ZipFile(a.apk);report={'xml_resources':[],'sqlite_schemas':[],'fonts':[],'binary_code_evidence':'static only','android_runtime':'NOT EXECUTED'}
    for entry in z.infolist():
        name=entry.filename
        if name.startswith('res/')and name.endswith('.xml'):
            data=z.read(entry)
            try:report['xml_resources'].append({'path':name,'nodes':axml(data)})
            except Exception as e:report['xml_resources'].append({'path':name,'parse_error':type(e).__name__})
        if name.endswith(('.ttf','.otf','.woff','.woff2')):report['fonts'].append(name)
        if name.endswith('.dex'):
            d=dex(z.read(entry))
            for text in d['strings']:
                if re.search(r'CREATE\s+TABLE|ALTER\s+TABLE|CREATE\s+INDEX',text,re.I):
                    report['sqlite_schemas'].append({'file':name,'sql':text[:4000],'classification':'framework or application string; ownership not inferred'})
    evidence=json.loads((out/'apk-evidence.json').read_text(encoding='utf-8'))
    for page in evidence['pages']:
        page['confidence']='静态发现'
    (out/'native-resource-evidence.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    (out/'page-inventory.json').write_text(json.dumps(evidence['pages'],ensure_ascii=False,indent=2),encoding='utf-8')
    print('Parsed',len(report['xml_resources']),'XML resources; SQL strings',len(report['sqlite_schemas']),'packaged fonts',len(report['fonts']))

if __name__=='__main__':main()
