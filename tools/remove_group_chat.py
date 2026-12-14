from pathlib import Path

root = Path(__file__).resolve().parents[1]
js = root / "EmptyBox/Resources/Web/Companion/app.js"
s = js.read_text(encoding="utf-8")
a = s.index("  // ---------------- three-person group chat ----------------")
b = s.index("  function setTabActive(tab) {", a)
s = s[:a] + s[b:]
s = s.replace('    $("screen-group").hidden = true;\n', "")
s = s.replace('    $("groupEntry").addEventListener("click", openGroup);\n', "")
a = s.index('    $("groupBack").addEventListener("click", renderHome);')
b = s.index('    $("dateBack").addEventListener', a)
s = s[:a] + s[b:]
s = s.replace('window.CompanionFeatures={state,showTab,openChat,openGroup,saveProfile,dateStart,dateSend,groupSend,', 'window.CompanionFeatures={state,showTab,openChat,saveProfile,dateStart,dateSend,')
s = s.replace('snapshot:()=>({state,dateState,groupChat}),', 'snapshot:()=>({state,dateState}),')
s = s.replace("    if(route==='group')openGroup();\n    else if(route==='date')showTab(route);", "    if(route==='date')showTab(route);")
js.write_text(s, encoding="utf-8")
assert "GROUP_KEY" not in s and "groupSend" not in s and "screen-group" not in s
print("Removed group dispatch, API route and state export")
