#!/usr/bin/env python3
"""Apply documented web compatibility changes atomically and idempotently."""
import hashlib, json, os, re
from pathlib import Path

def write(path, data):
    tmp=path.with_name(path.name+'.tmp'); tmp.write_bytes(data); os.replace(tmp,path)

def main():
    root=Path(__file__).resolve().parents[1]; web=root/'EmptyBox/Resources/Web'
    index=web/'index.html'; data=index.read_text(encoding='utf-8-sig')
    data=data.replace('版本 2.1.1','版本 2.2.0')
    data=data.replace('<script src="data/legacy.js?v=69"></script>', '<!-- APK referenced missing data/legacy.js; no legacy content invented. -->')
    if 'css/ios.css' not in data: data=data.replace('</head>','<link rel="stylesheet" href="css/ios.css" />\n</head>')
    if 'js/voice.js' not in data: data=data.replace('<script src="js/ai.js?v=69"></script>','<script src="js/ai.js?v=69"></script>\n<script src="js/voice.js?v=69"></script>')
    data=re.sub(r'<meta name="author"[^>]*>\s*','',data)
    data=re.sub(r'\s*<p class="(?:ob-credit|home-credit|author-line(?: douyin)?)">.*?</p>','',data,flags=re.S)
    data=re.sub(r'\s*<div class="group">\s*<h3>守护.*?</h3>.*?<div class="hint" id="guard-status".*?</div>\s*</div>','',data,flags=re.S)
    if 'class="app-version"' not in data: data=data.replace('<h3>关于</h3>','<h3>关于</h3>\n        <p class="app-version">版本 2.1.1</p>')
    write(index,data.encode('utf-8'))
    ai=web/'js/ai.js'; data=ai.read_text(encoding='utf-8-sig')
    data=data.replace('const raw = window.NativeHttp.post(', 'const raw = await window.NativeHttp.post(')
    write(ai,data.encode('utf-8'))
    app=web/'js/app.js'; data=app.read_text(encoding='utf-8-sig')
    for name in ['guardDiagText','guardRefresh','refreshPermStatuses']:
        old='function '+name+'() {'; new=old+'\n    if (window.IOSBridge) { window.IOSBridge.renderStatus(); return; }'
        if new not in data: data=data.replace(old,new)
    old="    toast(data.ai ? '已接入 AI' : '本地模式');"
    new="    if (window.IOSBridge) { bind(); inputWatcher(); } // iOS: finish first-run event initialization\n"+old
    if new not in data: data=data.replace(old,new)
    start=data.find('  function guardBridge() {'); end=data.find('  function manualPermHelp()',start)
    if start>=0 and end>start: data=data[:start]+data[end:]
    data=data.replace("    if (charId === 'load') guardNoteChat();",'').replace("    if (cid === 'load') guardNoteChat();",'').replace('    guardRefresh();','')
    start=data.find('    /* 键盘弹出时锁住立绘尺寸，避免被压缩 */'); end=data.find("    el.composer.addEventListener('submit'",start)
    if start>=0 and end>start: data=data[:start]+'    // iOS keyboard geometry is handled by ios-bridge.js.\n'+data[end:]
    write(app,data.encode('utf-8'))
    inventory=json.loads((root/'analysis/asset-inventory.json').read_text(encoding='utf-8')); changes=[]; unchanged=0
    for entry in inventory:
        if not entry['path'].startswith('assets/www/'): continue
        p=web/entry['path'][11:]; current=hashlib.sha256(p.read_bytes()).hexdigest() if p.exists() else None
        if current==entry['sha256']: unchanged+=1
        else: changes.append({'path':p.relative_to(root).as_posix(),'original_sha256':entry['sha256'],'ios_sha256':current})
    result={'original_web_files':unchanged+len(changes),'byte_identical':unchanged,'changed':changes,'added':['EmptyBox/Resources/ios-bridge.js','EmptyBox/Resources/Web/css/ios.css'],'missing_original_reference':'data/legacy.js'}
    (root/'analysis/port-diff.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(result,ensure_ascii=True,indent=2))

if __name__=='__main__': main()
