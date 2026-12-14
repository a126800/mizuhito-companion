import argparse,hashlib,json,shutil,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def inject(pack):
 manifest=json.loads((pack/'manifest.json').read_text(encoding='utf8'))
 for row in manifest['items']:
  p=pack/row['path']
  if not p.resolve().is_relative_to(pack.resolve()):raise ValueError('Unsafe resource path')
  if hashlib.sha256(p.read_bytes()).hexdigest()!=row['sha256']:raise ValueError('Resource checksum mismatch')
 if hashlib.sha256((pack/'config.js').read_bytes()).hexdigest()!=manifest['config_sha256']:raise ValueError('Config checksum mismatch')
 target=ROOT/'EmptyBox/Resources/Web/GamePrivate'
 if target.resolve().is_relative_to((ROOT/'EmptyBox/Resources/Web').resolve()) and target.is_dir():shutil.rmtree(target)
 shutil.copytree(pack,target)
 subprocess.run([sys.executable,str(ROOT/'tools/mizuhito_data.py'),'--pack',str(pack.resolve())],check=True)
 print('Verified private injection: '+str(len(manifest['items']))+' items')
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--pack',required=True,type=Path);a=p.parse_args();inject(a.pack)
