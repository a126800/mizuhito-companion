import re
from pathlib import Path
R=Path(__file__).resolve().parents[1];W=R/'EmptyBox/Resources/Web'
def edit(rel,fn):
 p=W/rel;s=p.read_text(encoding='utf8').lstrip('\ufeff');p.write_text(fn(s),encoding='utf8')
def main(s):
 s=s.replace('<title>空盒子.伴侣</title>','<title>蝶之毒华之锁.伴侣</title>')
 s=s.replace('<p class="ob-sub">三个人可以叫得不一样。之后随时能在设置里改。</p>','<p class="ob-sub">告诉瑞人该怎么称呼你。</p>')
 s=s.replace('<label class="ob-label">Load 叫你</label>','<label class="ob-label">瑞人叫你</label>')
 s=re.sub(r'\s*<label class="ob-label">(?:左见|林创) 叫你</label>\s*<input class="ob-input" id="ob-name-(?:zuo|lin)"[^>]*>','',s)
 s=s.replace('<h1>Load 自己的<br />十件事</h1>','<h1>野宫瑞人</h1>')
 s=s.replace('Load 自己的十个答案——他最喜欢的书、动物……你记住它们，他会很高兴。可以按游戏原设定，也可以自己改。','以游戏内可核对的内容为背景，不把旧角色信息当作事实。')
 s=s.replace('<h1>空盒子.伴侣</h1>','<h1>蝶之毒华之锁.伴侣</h1>')
 s=s.replace('EMPTY BOX · COMPANION','蝶之毒 华之锁 · 野宫瑞人').replace('今天，想和谁在一起？','今天，想和瑞人在一起吗？').replace('世界还在原处。他们都在等你。','瑞人一直在等你。')
 s=s.replace('          <button data-route="group"><span class="activity-symbol">☷</span><strong>三人群聊</strong><small>和他们一起聊</small></button>\n','')
 s=s.replace('<link rel="stylesheet" href="css/three-person.css">','')
 s=s.replace('<script src="data/corpus.js?v=69"></script>','<script src="data/corpus.js?v=69"></script>\n<script src="GamePrivate/config.js"></script>\n<script src="js/mizuhito-migration.js"></script>\n<script src="data/mizuhito-game.js"></script>')
 s=s.replace('<script src="js/home-card-videos.js"></script>','')
 s=re.sub(r'<script src="js/three-person-[^"]+\.js"></script>\n?','',s)
 return s
edit('index.html',main)
def companion(s):
 s=s.replace('<script src="ios-adapter.js"></script>','<script src="ios-adapter.js"></script>\n<script src="../GamePrivate/config.js"></script>\n<script src="../js/mizuhito-migration.js"></script>')
 s=s.replace('<script src="app.js?v=6.7"></script>','<script src="../js/game-audio.js"></script>\n<script src="app.js?v=6.7"></script>')
 s=s.replace('Load、左见、林创','野宫瑞人').replace('三个人，一份共同记忆','与你共享记忆')
 return s
edit('Companion/index.html',companion)
def sleep(s):
 a=s.index('  const CHARACTERS = {');b=s.index('  const KEY = "eb_sleep_v1";',a)
 replacement='''  const CHARACTERS={mizuhito:{name:"野宫瑞人",bg:"../GamePrivate/scenes/room_night.webp",alt:"../GamePrivate/scenes/room.webp"}};
  const LINES={mizuhito:["……你睡着了吗。我在这里。","今晚不用一个人。","你呼吸慢下来了。","如果醒来找不到我，就叫我的名字。"]};
'''
 s=s[:a]+replacement+s[b:];s=s.replace('let char = "load"','let char = "mizuhito"').replace('Empty Box · 睡眠陪伴','蝶之毒华之锁 · 睡眠陪伴').replace('SLEEP COMPANION','野宫瑞人 · 陪伴')
 return s
edit('Companion/sleep.html',sleep)
edit('js/persona-library.js',lambda s:s.replace("const IDS = {load:'load',zuo:'zuo',lin:'lin',zj:'zuo',lc:'lin'};","const IDS = {mizuhito:'mizuhito'};").replace("const NAMES = {load:'Load',zuo:'左见',lin:'林创'};","const NAMES = {mizuhito:'野宫瑞人'};"))
edit('js/unified-ui.js',lambda s:s.replace("['load','zuo','lin']","['mizuhito']").replace("['Load','左见','林创']","['瑞人']").replace("['proactiveCalls','角色主动来电'],","").replace("['jealousy','Load 吃醋互动'],","").replace(",'proactiveCalls'","").replace(",'jealousy'","").replace("Load、左见、林创","瑞人").replace("Companion/sprites/'+cid+'_normal.webp","GamePrivate/sprites/kimono/normal.webp"))
print('single-person surfaces and resource loading wired')
if __name__=='__main__':
 edit('index.html',main)
 print('single-person surfaces and resource loading wired')
