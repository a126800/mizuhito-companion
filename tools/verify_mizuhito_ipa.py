import argparse,hashlib,json,plistlib,struct,zipfile
from pathlib import Path
def verify(path):
 with zipfile.ZipFile(path) as z:
  assert z.testzip() is None;prefix='Payload/EmptyBox.app/';info=plistlib.loads(z.read(prefix+'Info.plist'))
  assert info['CFBundleDisplayName']=='蝶之毒华之锁.伴侣';assert info['CFBundleIdentifier']=='com.lily.mizuhito.companion'
  assert info['CFBundleShortVersionString']=='1.0';assert info['CFBundleVersion']=='44';assert info.get('CFBundleIcons')
  assert not any('three-person' in n or '/assets/chars/' in n or '/Companion/full/' in n for n in z.namelist())
  manifest=json.loads(z.read(prefix+'Web/GamePrivate/manifest.json'))
  for row in manifest['items']:assert hashlib.sha256(z.read(prefix+'Web/GamePrivate/'+row['path'])).hexdigest()==row['sha256']
  exe=z.read(prefix+info['CFBundleExecutable']);magic,cpu,_,kind,ncmds,_,_,_=struct.unpack_from('<8I',exe);assert magic==0xfeedfacf and cpu==0x100000c and kind==2
  assert b'_$sSS10FoundationE4data5using20allowLossyConversion' not in exe,'iOS 16 Foundation-incompatible String.data(using:) reference remains'
  pos=32;signature=False;minimum=None;sdk=None
  for _ in range(ncmds):
   cmd,size=struct.unpack_from('<II',exe,pos);assert size>=8
   if cmd==0x1d:
    offset,length=struct.unpack_from('<II',exe,pos+8);assert length>0 and offset+length<=len(exe);signature=True
   if cmd==0x32:
    platform,minos,sdkn=struct.unpack_from('<III',exe,pos+8);assert platform==2;minimum=f'{minos>>16}.{(minos>>8)&255}.{minos&255}';sdk=f'{sdkn>>16}.{(sdkn>>8)&255}.{sdkn&255}'
   pos+=size
  assert signature,'Missing Mach-O signature structure';assert minimum=='16.6.0',minimum
 return {'status':'PASS','sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'bytes':path.stat().st_size,'arm64':True,'signature_structure':True,'minimum_os':minimum,'sdk':sdk,'private_resource_files':len(manifest['items']),'foundation_missing_symbol_removed':True,'device_install':'NOT_TESTED','target_device_os':'iOS 16.6'}
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('ipa',type=Path);p.add_argument('--out',type=Path);a=p.parse_args();r=verify(a.ipa);text=json.dumps(r,indent=2);print(text)
 if a.out:a.out.write_text(text,encoding='utf8')
