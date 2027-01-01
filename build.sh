#!/bin/sh
# Dựng source jinsb (repo.json + packages + icons) vào thư mục docs/ (dùng cho GitHub Pages).
# Dùng: ./build.sh [đường-dẫn-jinsb]
set -e
cd "$(dirname "$0")"
JINSB="${1:-../jinsb}"
if [ ! -f "$JINSB/tools/make_source.py" ]; then
  echo "Không thấy $JINSB/tools/make_source.py" >&2
  echo "Dùng: ./build.sh /đường/dẫn/tới/jinsb" >&2
  exit 1
fi
rm -rf docs
python3 "$JINSB/tools/make_source.py" . -o docs
# Đổi URL icon theo nội dung icon để jinsb không dùng cache ảnh cũ của source.
python3 - <<'PY'
import hashlib, json, os
p = "docs/repo.json"
if os.path.isfile(p) and os.path.isfile("docs/icon.png"):
    d = json.load(open(p, encoding="utf-8"))
    h = hashlib.sha256(open("docs/icon.png", "rb").read()).hexdigest()[:8]
    d["icon"] = "icon.png?h=" + h
    json.dump(d, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
PY
# Trang giới thiệu nhỏ để mở địa chỉ gốc của GitHub Pages (repo.json vẫn là file source chính).
# Trang đọc thẳng repo.json nên tự liệt kê mọi tweak trong tweaks/.
python3 - <<'PY'
import html, json
repo = json.load(open("docs/repo.json", encoding="utf-8"))
rows = []
for p in repo.get("packages", []):
    rows.append(
        '<li><b>%s</b> %s — %s <a href="%s">gói</a></li>'
        % (html.escape(p["name"]), html.escape(p.get("version", "")),
           html.escape(p.get("description", "")), html.escape(p.get("file", "")))
    )
body = "\n".join(rows)
page = """<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>%s — source jinsb</title>
<style>body{font:16px/1.55 -apple-system,system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px;color:#111}
code{background:#f2f2f4;padding:2px 6px;border-radius:6px}a{color:#0a66ff}li{margin:6px 0}</style></head>
<body>
<h1>%s</h1>
<p>%s</p>
<ul>
%s
</ul>
<p><b>Cách dùng:</b> mở jinsb → tab <b>Sources</b> → nút <b>+</b> → nhập địa chỉ này rồi Install,
sau đó bật tweak ở tab <b>Tweaks</b> (ChatHeads) hoặc tab <b>Apps</b> → chọn Free Fire VN → <b>Inject</b> (Delta FFVN).</p>
<p>Nội dung source: <a href="repo.json">repo.json</a></p>
<p>Hướng dẫn đầy đủ: <a href="https://github.com/thuanh8631-max/ChatHeads">github.com/thuanh8631-max/ChatHeads</a></p>
</body></html>
""" % (html.escape(repo["name"]), html.escape(repo["name"]),
       html.escape(repo.get("description", "")), body)
open("docs/index.html", "w", encoding="utf-8").write(page)
PY
# ảnh tham chiếu chat head Messenger (không bị xoá khi build lại docs/)
if [ -d reference ]; then cp -R reference docs/reference; fi
touch docs/.nojekyll
echo "Xong. Thư mục docs/ sẵn sàng: bật GitHub Pages (nhánh main, thư mục /docs) là dùng được."
