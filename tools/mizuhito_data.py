import json,argparse
from pathlib import Path
R=Path(__file__).resolve().parents[1]
ap=argparse.ArgumentParser();ap.add_argument('--pack',type=Path,default=R/'game-resources-local/pack');args=ap.parse_args();raw=(args.pack/'config.js').read_text(encoding='utf8');config=json.loads(raw.split('=',1)[1].strip().removesuffix(';'))
outfits={'kimono':'着物','haori':'羽織','tuxedo':'タキシード','cat':'着物+猫耳'}
expressions=['normal','smile','happy','worry','sad','angry','eye','think','shy','okfine','cute','shy2','fun','eye_smile']
scenes=[{'id':'home','name':'瑞人的房间·昼','bg':'room','weight':8,'why':'在瑞人的房间','notes':['……你来了。'] }]
scenes += [{'id':s['id'],'name':s['name'],'bg':s['id'],'weight':2,'why':'去了'+s['name'],'notes':['我在这里。……你来吧。']} for s in config['scenes'] if s['id']!='room']
char={'id':'mizuhito','name':'野宫瑞人','alias':['瑞人'],'callUser':'你','title':'野宫瑞人','tagline':'……你来了。陪我坐一会儿吧。','color':'#7b5cff','accent':'#b6a6ff','spriteSet':'mizuhito_kimono','defaultEmotion':'normal','defaultBg':'room','bgs':[s['id'] for s in config['scenes']],'identity':config['persona'],'personality':['温柔、飘忽，带着倦意；画画是他的真心。'],'style':['说话轻而慢，短句，保留停顿。'],'memories':[],'examples':['……你来了。','慢慢说，我听着。'],'openers':['……你来了。陪我坐一会儿吧。'],'topics':['今天想画什么？','陪我坐一会儿','去庭园看看'],'places':scenes,'noteChance':0,'outfits':{'home':['mizuhito_kimono'],'out':['mizuhito_kimono','mizuhito_haori','mizuhito_tuxedo']},'voice':{}}
char['memories']=['【原作资料 · '+m['source']+'】'+m['title']+'：'+m['text'] for m in config.get('originalMemories',[])]
assets={'chars':{},'bg':{},'cg':{'mizuhito':['GamePrivate/'+c['file'] for c in config.get('cg',[])]}}
for outfit in outfits:
 key='mizuhito_'+outfit
 assets['chars'][key]={'avatar':'GamePrivate/sprites/'+outfit+'/normal.webp','expressions':{x:'GamePrivate/sprites/'+outfit+'/'+x+'.webp' for x in expressions}}
for s in config['scenes']:assets['bg'][s['id']]='GamePrivate/scenes/'+s['id']+'.webp'
voices=[{'id':v['id'],'text':v['text'],'file':v['file'],'script':v['script']} for v in config['voices']]
script="window.WORLD={name:'蝶之毒 华之锁',summary:['大正时代的野宫家。游戏台词和当前对话构成瑞人的回忆来源。','将原作设定与瑞人路线剧情区分；结局不视为当前已发生事实。'],rules:['以瑞人本人视角说话。','回复简短、温柔、文雅，不使用网络俚语。','不替对方说话；记忆只记录对方明确表达且当前瑞人对话确认的事实。']};\n"
script+='window.CHARACTERS='+json.dumps({'mizuhito':char},ensure_ascii=False,separators=(',',':'))+';\n'
script+='window.ASSETS='+json.dumps(assets,ensure_ascii=False,separators=(',',':'))+';\n'
script+="window.PLAYER={displayName:'',names:{},realName:'',route:'野宫瑞人 · 陪伴',quiz:[],notes:[]};\n"
script+='window.CORPUS='+json.dumps({'mizuhito':[v['text'] for v in voices]},ensure_ascii=False,separators=(',',':'))+';\nwindow.PERSONA_PRESETS=[];\n'
out=R/'EmptyBox/Resources/Web/data/mizuhito-game.js';out.parent.mkdir(parents=True,exist_ok=True);out.write_text(script,encoding='utf8')
