"""Package only manifest-listed files; the output belongs in private storage only."""
import argparse,hashlib,json,os,zipfile
from pathlib import Path

def main():
 p=argparse.ArgumentParser();p.add_argument('--pack',required=True,type=Path);p.add_argument('--out',required=True,type=Path);a=p.parse_args()
 manifest=json.loads((a.pack/'manifest.json').read_text(encoding='utf8'));entries=[row['path'] for row in manifest['items']]+['manifest.json','config.js']
 for row in manifest['items']:
  src=(a.pack/row['path']).resolve();assert src.is_relative_to(a.pack.resolve())
  assert hashlib.sha256(src.read_bytes()).hexdigest()==row['sha256'],row['path']
 assert hashlib.sha256((a.pack/'config.js').read_bytes()).hexdigest()==manifest['config_sha256']
 a.out.parent.mkdir(parents=True,exist_ok=True);temp=a.out.with_suffix('.tmp')
 with zipfile.ZipFile(temp,'w',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
  for rel in entries:z.write(a.pack/rel,rel)
 os.replace(temp,a.out)
 print(json.dumps({'items':len(manifest['items']),'bytes':a.out.stat().st_size,'sha256':hashlib.sha256(a.out.read_bytes()).hexdigest(),'output':str(a.out)}))
if __name__=='__main__':main()
