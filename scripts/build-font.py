#!/usr/bin/env python3
"""產生 public/fonts/ 的中文圓體子集：只留專案真的用到的字，離線也能載入。

新增了字型裡沒有的字時，npm test 會失敗，照下面步驟重跑一次即可：
  npm pack @fontsource-variable/chiron-goround-tc && tar xzf *.tgz
  pip install fonttools brotli
  python3 scripts/build-font.py package/files
"""
import pathlib, sys, tempfile
from fontTools.merge import Merger
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "fonts"
WEIGHTS = {"medium": 500, "black": 800}


def used_chars() -> set[int]:
    chars = set(range(0x20, 0x7F))
    for p in (ROOT / "src").rglob("*"):
        if p.suffix in (".ts", ".tsx"):
            chars |= {ord(c) for c in p.read_text(encoding="utf-8") if ord(c) > 0x7F}
    return chars


def main(files: pathlib.Path) -> None:
    need = used_chars()
    OUT.mkdir(parents=True, exist_ok=True)
    covered: set[int] = set()
    slices = []
    # 拉丁字母的切片先放，標點以它為準
    for f in sorted(files.glob("*.woff2"), key=lambda p: ("latin-wght" not in p.name, p.name)):
        keep = (set(TTFont(f, lazy=True).getBestCmap()) & need) - covered
        if keep:
            covered |= keep
            slices.append((f, keep))
    for name, weight in WEIGHTS.items():
        with tempfile.TemporaryDirectory() as tmp:
            parts = []
            for i, (f, keep) in enumerate(slices):
                font = instantiateVariableFont(TTFont(f), {"wght": weight})
                opt = Options()
                opt.layout_features = []
                opt.drop_tables += ["vhea", "vmtx", "VORG", "BASE", "GSUB", "GPOS", "GDEF", "STAT", "avar"]
                opt.hinting = False
                sub = Subsetter(opt)
                sub.populate(unicodes=keep)
                sub.subset(font)
                path = f"{tmp}/{i}.ttf"
                font.flavor = None
                font.save(path)
                parts.append(path)
            merged = Merger().merge(parts)
            merged.flavor = "woff2"
            out = OUT / f"tinytap-{name}.woff2"
            merged.save(out)
            print(out.relative_to(ROOT), f"{out.stat().st_size / 1024:.0f} KB")
    (OUT / "charset.txt").write_text("".join(map(chr, sorted(covered))), encoding="utf-8")
    print(len(covered), "字；字型沒有的：", "".join(chr(c) for c in sorted(need - covered)))


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]))
