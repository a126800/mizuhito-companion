import argparse,hashlib,json,plistlib,re,subprocess
from pathlib import Path
R=Path(__file__).resolve().parents[1];W=R/'EmptyBox/Resources/Web'
def main():
 p=argparse.ArgumentParser();p.add_argument('--source-only',action='store_true');a=p.parse_args()
 info=plistlib.loads((R/'EmptyBox/Info.plist').read_bytes());assert info['CFBundleDisplayName']=='蝶之毒华之锁.伴侣'
 assert not list((W/'js').glob('three-person-*.js'));assert not (W/'assets').exists()
 index=(W/'index.html').read_text(encoding='utf8');assert 'data-route="group"' not in index
 scripts=[p for p in W.rglob('*.js') if 'GamePrivate' not in p.parts]+[R/'EmptyBox/Resources'/n for n in ['ios-bridge.js','companion-adapter.js','durable-storage.js','netease-login.js']]
 for f in scripts:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
 inline=0
 for f in W.rglob('*.html'):
  for attrs,s in re.findall(r'<script\b([^>]*)>([\s\S]*?)</script>',f.read_text(encoding='utf8'),re.I):
   if 'src=' in attrs or not s.strip():continue
   result=subprocess.run(['node','--check'],input=s,text=True,capture_output=True);assert result.returncode==0,str(f)+': '+result.stderr;inline+=1
 assert (W/'Companion/ios-adapter.js').read_bytes()==(R/'EmptyBox/Resources/companion-adapter.js').read_bytes()
 count=0
 if not a.source_only:
  pack=W/'GamePrivate';manifest=json.loads((pack/'manifest.json').read_text(encoding='utf8'))
  for row in manifest['items']:
   f=pack/row['path'];assert f.resolve().is_relative_to(pack.resolve());assert hashlib.sha256(f.read_bytes()).hexdigest()==row['sha256'];count+=1
  assert hashlib.sha256((pack/'config.js').read_bytes()).hexdigest()==manifest['config_sha256']
  assert (W/'data/mizuhito-game.js').is_file();assert len(list((pack/'sprites').rglob('*.webp')))==56
  assert len(list((pack/'scenes').glob('*.webp')))==6;assert len(list((pack/'bgm').glob('*.m4a')))==13;assert len(list((pack/'voice').glob('*.m4a')))==291
 print(json.dumps({'status':'PASS','javascript':len(scripts),'inline_scripts':inline,'verified_private_files':count,'native_device':'NOT_TESTED'}))
if __name__=='__main__':main()
