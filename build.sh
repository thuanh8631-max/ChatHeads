#!/bin/sh
# Dựng source jinsb (repo.json + packages + icons) vào thư mục public/.
# Dùng: ./build.sh [đường-dẫn-jinsb]
set -e
cd "$(dirname "$0")"
JINSB="${1:-../jinsb}"
if [ ! -f "$JINSB/tools/make_source.py" ]; then
  echo "Không thấy $JINSB/tools/make_source.py" >&2
  echo "Dùng: ./build.sh /đường/dẫn/tới/jinsb" >&2
  exit 1
fi
rm -rf public
python3 "$JINSB/tools/make_source.py" . -o public
echo "Xong. Thư mục public/ sẵn sàng để đưa lên web server."
