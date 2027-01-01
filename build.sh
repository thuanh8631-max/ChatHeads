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
# Trang giới thiệu nhỏ để mở địa chỉ gốc của GitHub Pages (repo.json vẫn là file source chính).
cat > docs/index.html <<'HTML'
<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ChatHeads — source jinsb</title>
<style>body{font:16px/1.55 -apple-system,system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px;color:#111}
code{background:#f2f2f4;padding:2px 6px;border-radius:6px}a{color:#0a66ff}</style></head>
<body>
<h1>ChatHeads</h1>
<p>Source tweak <b>jinsb</b> (iOS 27): bong bóng chat nổi cho Messages, Zalo, Messenger, Telegram.
Chạm bong bóng để mở cửa sổ nổi có giao diện thật của app.</p>
<p><b>Cách dùng:</b> mở jinsb → tab <b>Sources</b> → nút <b>+</b> → nhập địa chỉ này rồi Install,
sau đó bật ChatHeads ở tab Tweaks.</p>
<p>Nội dung source: <a href="repo.json">repo.json</a> ·
<a href="packages/com.tweakhay.chatheads-1.8.13.json">gói 1.8.13</a></p>
<p>Hướng dẫn đầy đủ: <a href="https://github.com/thuanh8631-max/ChatHeads">github.com/thuanh8631-max/ChatHeads</a></p>
</body></html>
HTML
# ảnh tham chiếu chat head Messenger (không bị xoá khi build lại docs/)
if [ -d reference ]; then cp -R reference docs/reference; fi
touch docs/.nojekyll
echo "Xong. Thư mục docs/ sẵn sàng: bật GitHub Pages (nhánh main, thư mục /docs) là dùng được."
