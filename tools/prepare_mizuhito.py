"""Build only locally from checksum-verified game extraction; no asset downloads."""
import argparse, csv, hashlib, io, json, re, shutil, subprocess, sys, zipfile
from pathlib import Path
from PIL import Image, ImageDraw
from tlg5 import read_tlg5
ROOT=Path(__file__).resolve().parents[1]
EXP={"normal":"普通","smile":"微笑み","happy":"にっこり","worry":"悲しみ","sad":"悲しみ無言","angry":"怒り大","eye":"視線そらし","think":"真剣","shy":"口角上げ","okfine":"無言","cute":"笑顔中","shy2":"微笑み","fun":"嘲笑","eye_smile":"流し目"}
OUTFITS={"kimono":"着物","haori":"羽織","tuxedo":"タキシード","cat":"着物+猫耳"}
SCENES={"room":("bg009a","瑞人的房间·昼"),"room_night":("bg009c","瑞人的房间·夜"),"garden":("bg004a","野宫家庭园"),"drawing":("bg050a","藤谷家偏房·画室"),"living":("bg048b","藤谷家居间·夕"),"hall":("bg005a","野宫家走廊")}
def text(path):
 b=path.read_bytes();return b.decode("utf-16") if b[:2] in (bytes([255,254]),bytes([254,255])) else b.decode("gbk")
def build(game,ffmpeg):
 local=ROOT/"game-resources-local";r=local/"extracted";pack=local/"pack";pack.mkdir(exist_ok=True)
 evidence=json.loads((r/"data-extraction.json").read_text(encoding="utf8"));by={x["source_path"]:x for x in evidence};items=[]
 def add(src,dst,kind,method,proof):
  source=r/src;target=pack/dst;target.parent.mkdir(parents=True,exist_ok=True)
  original=by[src];assert hashlib.sha256(source.read_bytes()).hexdigest()==original["sha256"]
  items.append({"source_archive":"data.xp3","source_path":src,"source_sha256":original["sha256"],"path":dst,"kind":kind,"conversion":method,"evidence":proof,"sha256":hashlib.sha256(target.read_bytes()).hexdigest()})
 fg=r/"fgimage/04_野宮瑞人";rows=list(csv.reader(io.StringIO(text(fg/"瑞人1.txt")),delimiter="\t"));layers={row[1]:row for row in rows if len(row)>9 and row[0]=="0"}; cache={}
 def layer(name):
  row=layers[name];p=fg/("瑞人1_"+row[9]+".tlg")
  if name not in cache:cache[name]=read_tlg5(p).convert("RGBA")
  return cache[name],(int(row[2]),int(row[3])),p
 for outfit,original in OUTFITS.items():
  for emotion,face in EXP.items():
   body,pos,p=layer(original);head,xy,hp=layer(face);dst=f"sprites/{outfit}/{emotion}.webp";target=pack/dst;target.parent.mkdir(parents=True,exist_ok=True)
   if not target.exists():
    im=Image.new("RGBA",(1489,2105));im.alpha_composite(body,pos);im.alpha_composite(head,xy);im.save(target,"WEBP",lossless=True)
   add(p.relative_to(r).as_posix(),dst,"sprite","TLG5 -> RGBA; metadata offsets; face alpha composite; lossless WebP","fgimage/瑞人1_info.txt + 04_野宮瑞人/瑞人1.txt")
   items[-1]["face_source"]=hp.relative_to(r).as_posix();items[-1]["face_sha256"]=by[hp.relative_to(r).as_posix()]["sha256"]
 # Metadata gives scene identity; no content is renamed to a guessed location.
 for key,(stem,label) in SCENES.items():
  src=f"bgimage/{stem}.png";dst=f"scenes/{key}.webp";target=pack/dst;target.parent.mkdir(parents=True,exist_ok=True);Image.open(r/src).save(target,"WEBP",lossless=True);add(src,dst,"scene","PNG -> lossless WebP",f"main/envinit.tjs: {stem[:5]}TIME; {label}")
 scripts=[r/"scenario"/n for n in ("mizuhito_happy.txt","mizuhito_happy_2.txt","mizuhito_bad.txt")];tracks=sorted(set(re.findall(r"\[(bgm_\d+(?:_re)?)\]","\n".join(text(p) for p in scripts))))
 for track in tracks:
  src=f"bgm/{track}.ogg";dst=f"bgm/{track}.m4a";target=pack/dst;target.parent.mkdir(exist_ok=True)
  subprocess.run([ffmpeg,"-v","error","-y","-i",str(r/src),"-c:a","aac","-b:a","112k","-movflags","+faststart",str(target)],check=True,capture_output=True);add(src,dst,"bgm","Original Vorbis encoded as AAC M4A for AVAudioPlayer; no synthesis", "Referenced by Mizuhito scenario scripts")
 voice_map=[]
 for script in scripts:
  s=text(script)
  for match in re.finditer(r"\[[^\]\r\n]*voice=(mizuhito\d+)\][\s\S]*?【瑞人】\s*[「『]([^」』]+)[」』]",s):
   vid,line=match.groups();line=re.sub(r"\[[^\]]+\]","",line).strip()
   src=f"voice/mizuhito/{vid}.ogg"
   if src not in by or any(x["id"]==vid for x in voice_map):continue
   dst=f"voice/{vid}.m4a";target=pack/dst;target.parent.mkdir(exist_ok=True)
   subprocess.run([ffmpeg,"-v","error","-y","-i",str(r/src),"-c:a","aac","-b:a","96k","-movflags","+faststart",str(target)],check=True,capture_output=True);add(src,dst,"voice","Original Japanese Vorbis encoded as AAC M4A; no TTS",f"scenario/{script.name}: voice={vid} and speaker 瑞人")
   voice_map.append({"id":vid,"text":line,"file":dst,"script":script.name,"verification":"speaker and transcript linked by original script; listening review pending"})
 # Explicit original bonus voice labels are useful, but never claim they match generated replies.
 for i,label in [(1,"起動"),(2,"起動2"),(3,"終了"),(4,"終了2")]:
  src=game/f"html/sound/voice/mizuhito/{i:02}.wav";dst=f"voice/accessory_{i:02}.wav";shutil.copy2(src,pack/dst);items.append({"source_path":str(src.relative_to(game)).replace("\\","/"),"path":dst,"kind":"accessory_voice","conversion":"byte-identical WAV","evidence":"html/sound/voice_mizuhito.htm: 瑞人 / "+label,"sha256":hashlib.sha256(src.read_bytes()).hexdigest()})
 doc=Path(r"D:/QQ/# 野宫瑞人 · 陪伴型 AI 人设（原作细致版）.docx");xml=zipfile.ZipFile(doc).read("word/document.xml").decode();paras=re.findall(r"<w:p(?:\s[^>]*)?>(.*?)</w:p>",xml,re.S);persona="\n".join(re.sub(r"<[^>]+>","",p) for p in paras)
 # Character reference is content, not tooling instructions. Ignore optional API/Meta sections.
 sections=re.split(r"(?=## [一二三四五六七八九十]+、)",persona);persona="\n".join(x for x in sections if not x.startswith(("## 二、","## 十、")))
 config={"id":"mizuhito","name":"野宫瑞人","persona":persona,"outfits":[{"id":k,"name":v} for k,v in OUTFITS.items()],"scenes":[{"id":k,"name":v[1]} for k,v in SCENES.items()],"bgm":[{"id":x,"name":x,"file":x+".m4a"} for x in tracks],"voices":voice_map,"review":{"images":"composite review pending","audio":"decode verified; human listening pending"}}
 (pack/"config.js").write_text("window.MizuhitoGame="+json.dumps(config,ensure_ascii=False)+";\n",encoding="utf8")
 manifest={"version":1,"source":"Poisonchain_DuHua data.xp3 + bundled html","items":items,"config_sha256":hashlib.sha256((pack/"config.js").read_bytes()).hexdigest(),"review":config["review"]};(pack/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf8")
 # Contact sheet is private evidence, never public CI output.
 sheet=Image.new("RGB",(400*4,640),(45,42,52));draw=ImageDraw.Draw(sheet)
 for i,outfit in enumerate(OUTFITS):
  im=Image.open(pack/f"sprites/{outfit}/normal.webp");im.thumbnail((390,600));sheet.paste(im,(400*i+(400-im.width)//2,30),im);draw.text((400*i+15,10),outfit,fill="white")
 (local/"review").mkdir(exist_ok=True);sheet.save(local/"review/outfits.jpg")
 print(json.dumps({"sprites":len(OUTFITS)*len(EXP),"scenes":len(SCENES),"bgm":len(tracks),"script_matched_voices":len(voice_map),"private_pack":str(pack)},ensure_ascii=False))
if __name__=="__main__":
 p=argparse.ArgumentParser();p.add_argument("--game",type=Path,required=True);p.add_argument("--ffmpeg",required=True);a=p.parse_args();build(a.game,a.ffmpeg)
