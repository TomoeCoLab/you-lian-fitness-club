"""Optional maintenance tool. Pass a folder containing Google Fonts' two variable TC files.
Uses fonttools and brotli. See DESIGN.md for the original files and licenses.
"""
import re
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
source, dest = root / "src", root / "public" / "fonts"
fonts = Path(sys.argv[1])
cjk = re.compile(r"[\u3000-\u303f\u3100-\u312f\u3400-\u9fff\uf900-\ufaff\uff01-\uff60]")

def glyphs(files):
    return set(cjk.findall("".join(path.read_text(encoding="utf-8") for path in files)))

# Browsers only fetch the next face when a character is absent in the first.
# Latin, new user-generated text and rare characters can use native fallbacks.
start = ["App", "Brand", "ClubPhoto", "Calendar", "LoginScreen", "TodayTraining",
         "HeroCarousel", "ActivityRail", "FriendFeed", "PwaStatus", "Navigation", "ProfileMenu"]
core = glyphs(p for p in source.rglob("*.tsx") if p.stem in start)
catalog = (source / "data" / "exerciseCatalog.generated.ts").read_text(encoding="utf-8")
titles = set(cjk.findall("".join(re.findall(r'"(?:name|equipment|difficulty)": "(.+?)"', catalog))))
ui = glyphs(p for p in source.rglob("*.ts*") if not p.name.endswith(".generated.ts"))
body = ui | set(cjk.findall(catalog))

for face, name, chars in [
    ("Sans", "sans-ui", core),
    ("Sans", "sans-book", body - core),
    ("Serif", "serif-ui", core | titles),
    ("Serif", "serif-book", ui - core - titles),
]:
    output = dest / f"tc-{name}.woff2"
    subprocess.run([
        "pyftsubset", str(fonts / f"Noto{face}TC.ttf"),
        "--text=" + "".join(sorted(chars)), "--flavor=woff2",
        "--layout-features=*", "--name-IDs=*", "--name-languages=*",
        "--output-file=" + str(output),
    ], check=True)
    print(name, len(chars), output.stat().st_size, flush=True)
