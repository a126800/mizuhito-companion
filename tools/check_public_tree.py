import subprocess
from pathlib import Path
files=subprocess.check_output(['git','ls-files','-z']).decode().split('\0')
bad=[p for p in files if any(x in Path(p).parts for x in ['GamePrivate','game-resources-local','work','analysis']) or p.endswith(('mizuhito-game.js','.ipa','.xp3','.ogg','.wav','.mp3','.tlg'))]
assert not bad,'Private-resource paths tracked (filenames withheld)'
print('PASS: no private resource or output paths tracked')
