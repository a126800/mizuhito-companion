#!/usr/bin/env python3
"""Copy verified, explicitly named game files into a git-ignored local resource pack.

This never places game assets in the source tree or build logs. The XP3 archives
are intentionally not treated as extracted until a compatible extractor is run.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
from pathlib import Path

FILES = {
    "promo/mizuhito.jpg": ("html/sozai/mizuhito.jpg", "promo portrait; not a full-body sprite"),
    "promo/mizuhito2.jpg": ("html/sozai/mizuhito2.jpg", "promo portrait; inspect visually before use"),
    "voice/01.wav": ("html/sound/voice/mizuhito/01.wav", "voice page labels this as Mizuhito; audio not semantically transcribed"),
    **{f"voice/{i:02d}.wav": (f"html/sound/voice/mizuhito/{i:02d}.wav", "voice page labels this as Mizuhito; audio not semantically transcribed") for i in range(2, 17)},
}

def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--game", type=Path, required=True)
    ap.add_argument("--output", type=Path, default=Path("game-resources-local"))
    args = ap.parse_args()
    root = args.game.resolve()
    out = args.output.resolve()
    manifest = {"source": str(root), "items": [], "unextracted_archives": []}
    for rel, (src_rel, note) in FILES.items():
        src = root / src_rel
        if not src.is_file():
            raise SystemExit(f"Missing expected game file: {src}")
        dst = out / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
        manifest["items"].append({"source_path": src_rel, "local_path": rel, "sha256": sha256(dst), "note": note})
    for rel in ("data.xp3", "patchfont.xp3"):
        p = root / rel
        manifest["unextracted_archives"].append({"path": rel, "present": p.is_file(), "bytes": p.stat().st_size if p.is_file() else None})
    out.mkdir(parents=True, exist_ok=True)
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Copied {len(manifest['items'])} explicitly indexed files into ignored directory: {out}")
    print("No archive extraction, visual/audio review, or app integration is claimed by this importer.")

if __name__ == "__main__":
    main()
