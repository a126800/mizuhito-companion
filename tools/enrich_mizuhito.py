"""Enrich an existing local private pack using checksum-verified original game files."""
import argparse,csv,hashlib,io,json,re,shutil,os
from functools import lru_cache
from pathlib import Path
from PIL import Image,ImageDraw
from prepare_mizuhito import text,EXP,OUTFITS
from tlg5 import read_tlg5
R=Path(__file__).resolve().parents[1]

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--rebuild-mouth',action='store_true');ap.add_argument('--pack',type=Path,default=R/'game-resources-local/pack');ap.add_argument('--extracted',type=Path,default=R/'game-resources-local/extracted');a=ap.parse_args();p=a.pack;r=a.extracted
 old=json.loads((p/'manifest.json').read_text(encoding='utf8'))
 for row in old['items']:
  assert hashlib.sha256((p/row['path']).read_bytes()).hexdigest()==row['sha256'],row['path']
 evidence={x['source_path']:x for x in json.loads((r/'data-extraction.json').read_text(encoding='utf8'))}
 config=json.loads((p/'config.js').read_text(encoding='utf8').split('=',1)[1].strip().removesuffix(';'))
 backup=R/'work/backups/pack-config-build32';backup.mkdir(parents=True,exist_ok=True)
 for name in ['manifest.json','config.js']:
  if not (backup/name).exists():shutil.copy2(p/name,backup/name)
 items=[x for x in old['items'] if x['kind'] not in ['portrait','mouth_frame','cg']]
 def add(src,dst,kind,conversion,proof,extra=None):
  rel=src.relative_to(r).as_posix();source=evidence[rel];assert hashlib.sha256(src.read_bytes()).hexdigest()==source['sha256'],rel
  row={'source_archive':'data.xp3','source_path':rel,'source_sha256':source['sha256'],'path':dst,'kind':kind,'conversion':conversion,'evidence':proof,'sha256':hashlib.sha256((p/dst).read_bytes()).hexdigest()}
  if extra:row.update(extra)
  items.append(row)
 # One actually cropped portrait is shared by circular avatars and the listening disc.
 portrait=p/'portraits/mizuhito.png';portrait.parent.mkdir(exist_ok=True)
 Image.open(p/'sprites/kimono/normal.webp').convert('RGBA').crop((490,90,940,540)).resize((450,450),Image.Resampling.LANCZOS).save(portrait)
 fg=r/'fgimage/04_野宮瑞人';rows=list(csv.reader(io.StringIO(text(fg/'瑞人1.txt')),delimiter='\t'));layers={x[1]:x for x in rows if len(x)>9 and x[0]=='0'}
 add(fg/'瑞人1_73.tlg','portraits/mizuhito.png','portrait','Crop original kimono composite to face; PNG','Original sprite face crop at (490,90)-(940,540)')
 @lru_cache(maxsize=64)
 def layer(name):
  row=layers[name];src=fg/('瑞人1_'+row[9]+'.tlg');assert hashlib.sha256(src.read_bytes()).hexdigest()==evidence[src.relative_to(r).as_posix()]['sha256']
  return read_tlg5(src).convert('RGBA'),(int(row[2]),int(row[3])),src
 patches=[]
 for name in ['無言','笑顔中']:
  im,xy,src=layer(name);canvas=Image.new('RGBA',(1489,2105));canvas.alpha_composite(im,xy);patches.append((canvas.crop((610,402,770,461)),src))
 for outfit,bodyname in OUTFITS.items():
  body,xy,bp=layer(bodyname)
  for emotion,facename in EXP.items():
   face,pos,fp=layer(facename)
   for n,(patch,mp) in enumerate(patches):
    features=Image.new('RGBA',(1489,2105));features.alpha_composite(face,pos);features.paste((0,0,0,0),(610,402,770,461));features.alpha_composite(patch,(610,402))
    composed=Image.new('RGBA',(1489,2105));composed.alpha_composite(body,xy);composed.alpha_composite(features)
    dst=f'mouth/{outfit}/{emotion}_{n}.webp';target=p/dst;target.parent.mkdir(parents=True,exist_ok=True)
    if a.rebuild_mouth or not target.exists():composed.save(target,'WEBP',lossless=True,method=0)
    add(fp,dst,'mouth_frame','Original body and expression composite; replace only mouth region with original closed/open feature crop','瑞人1.txt original offsets; two-frame mouth, not phoneme-level synthesis',{'body_source':bp.relative_to(r).as_posix(),'mouth_source':mp.relative_to(r).as_posix()})
 # Resolve event ownership by actual mentions in Mizuhito route scripts, never by a numeric guess.
 scripts=sorted((r/'scenario').glob('mizuhito_*.txt'));refs={}
 for script in scripts:
  s=text(script)
  for m in re.finditer(r'\[(?:ev\s+)?(ev\d{3}[a-z]?)(?=[\s\]])',s,re.I):refs.setdefault(m[1],[]).append(script.name)
 names={}
 for row in csv.reader(io.StringIO(text(r/'main/cglist.csv'))):
  if row and not row[0].startswith('#'):
   for stem in row[2:]:
    if stem:names[stem]=row[1]
 cgs=[]
 for stem,proof in sorted(refs.items()):
  src=r/f'evimage/{stem}.png'
  if not src.exists():raise FileNotFoundError(src)
  dst=f'cg/{stem}.webp';target=p/dst;target.parent.mkdir(exist_ok=True);Image.open(src).save(target,'WEBP',lossless=True)
  title=names.get(stem,stem);cgs.append({'id':stem,'name':title,'file':dst,'scripts':sorted(set(proof))})
  add(src,dst,'cg','Original PNG -> lossless WebP','Referenced event in '+', '.join(sorted(set(proof))))
 # Original route transcripts are an explicit, separate reference bank, not fabricated player memories.
 memories=[]
 for script in scripts:
  content=text(script)
  title=re.search(r'^\*[^|\r\n]+\|([^\r\n]+)',content,re.M)
  memories.append({'title':title[1] if title else script.stem,'source':script.name,'text':'此为原作路线资料，剧情与结局不视为当前对话已发生事实。'})
  lines=[v for v in config['voices'] if v['script']==script.name]
  # Keep curated compact excerpts with direct source IDs; no account/user facts are introduced.
  for v in lines[:12]:memories.append({'title':'原作台词 '+v['id'],'source':script.name,'text':v['text']})
 config.update({'portrait':'portraits/mizuhito.png','mouthFrames':True,'cg':cgs,'originalMemories':memories})
 # Some old resource packs exposed .wav, while later packs use AAC. Honor the verified manifest.
 for track in config['bgm']:
  match=next(x for x in items if x['kind']=='bgm' and Path(x['path']).stem==track['id']);track['file']=Path(match['path']).name
 (p/'config.js').write_text('window.MizuhitoGame='+json.dumps(config,ensure_ascii=False)+';\n',encoding='utf8')
 (p/'config.json').write_text(json.dumps(config,ensure_ascii=False),encoding='utf8')
 manifest={**old,'version':3,'items':items,'config_sha256':hashlib.sha256((p/'config.js').read_bytes()).hexdigest()};(p/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
 public={**manifest,'config_sha256':'PRIVATE','review':{'images':'original-source identity and conversion verified; per-image visual review separate'}}
 (R/'docs/resource-inventory.json').write_text(json.dumps(public,ensure_ascii=False,indent=2),encoding='utf8')
 sheet=Image.new('RGB',(280*5,210*((len(cgs)+4)//5)),(24,22,30));draw=ImageDraw.Draw(sheet)
 for i,c in enumerate(cgs):
  im=Image.open(p/c['file']).convert('RGB');im.thumbnail((274,180));x=(i%5)*280;y=(i//5)*210;sheet.paste(im,(x,y+20));draw.text((x+5,y+3),c['id'],fill='white')
 (R/'work/review32').mkdir(parents=True,exist_ok=True);sheet.save(R/'work/review32/cg-contact.jpg')
 print(json.dumps({'items':len(items),'original_memories':len(memories),'CG':len(cgs),'mouth_frames':112,'portrait':1},ensure_ascii=False))
if __name__=='__main__':main()
