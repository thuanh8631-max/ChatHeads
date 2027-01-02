// ChatHeads - bong bóng chat nổi cho mọi app (tweak jinsb, chạy trong SpringBoard).
//
// 1) Bong bóng: mỗi app được bật có một cửa sổ nhỏ đúng bằng viên bong bóng, nằm trên cửa sổ
//    của app (windowLevel 1150, dưới alert). Vì cửa sổ chỉ phủ đúng viên bong bóng nên chạm ra
//    ngoài không bị chặn: cảm ứng vẫn đi xuống app như thường. Cửa sổ của tweak không quay theo
//    giao diện nên toạ độ trong đó luôn là toạ độ dựng đứng của màn hình; viên bong bóng được
//    xoay ngược lại để luôn đứng theo giao diện.
//
// 2) Cửa sổ nổi (chat head kiểu Android): chạm bong bóng sẽ mở một cửa sổ nổi chứa CHÍNH
//    giao diện app (scene của app được "host" lại trong SpringBoard), không phải mở app toàn
//    màn hình. Cách làm theo tweak MilkyWay / SplitFloat: xin scene của app qua
//    SBSceneManager, dựng _UISceneLayerHostContainerView, lấy từng layer bằng
//    _createHostViewForLayer:, ép scene foreground để app vẽ, giữ tiến trình bằng RBSAssertion
//    và đẩy lại foreground định kỳ. Layer bàn phím (_UIExternalSceneLayerHostView) nằm ở cửa
//    sổ riêng cấp cao (UIWindowLevelAlert + 1000). Cửa sổ dùng SBFTouchPassThroughWindow (nó
//    trả nil khi chạm vào chính nó) để chạm ra ngoài cửa sổ vẫn xuống app bên dưới.
//    Nếu không dựng được cửa sổ (app không có scene sau khi chờ), tweak mở app toàn màn hình
//    như cũ để không "đứng hình".
//
// Không thể truyền block sang SpringBoard. Cảm ứng dùng gesture recognizer của UIKit: pan và tap
// nhắm vào cửa sổ bong bóng với action "addGestureRecognizer:". Khi có cử chỉ, UIKit gọi
// [cửa sổ addGestureRecognizer:recognizer]; hook -[UIWindow addGestureRecognizer:] bắt lời gọi
// có recognizer của ta, đọc state() và xử lý, còn các lời gọi khác đi tiếp bản gốc. Cửa sổ nổi
// dùng cùng cơ chế: recognizer gắn lên thanh tiêu đề / nút, target là cửa sổ nổi.
//
// Chọn action này vì nó an toàn cả khi hook không chạy (tweak tắt): bản gốc nhận đúng một
// UIGestureRecognizer - thêm lại recognizer đã gắn, vô hại. Khi tắt tweak, recognizer được gỡ
// khỏi cửa sổ trong onSwitch(false). Lời gọi addGestureRecognizer: của chính tweak lúc gắn cũng
// đi qua hook; cờ st.attaching cho nó đi thẳng bản gốc. (jinsb chạy hook lồng trên hàng đợi tweak
// qua pump idle poll, nên không có chờ đợi 0,3 s.)
//
// Lưu ý: một lời gọi phương thức không có sẽ đặt "exception" cho JSContext chứ không ném ra
// JS, nên try/catch không bắt được. Mọi API tuỳ chọn đều được kiểm tra respondsToSelector_
// trước khi gọi.

(function () {
  "use strict";

  // Chỉ một bong bóng: mở cửa sổ nổi liệt kê tất cả app trong máy để chọn.
  var APPS = [
    { key: "apps", name: "Ứng dụng", bundle: "", symbol: "square.grid.2x2.fill",
      color: [0.50, 0.34, 0.88], side: "R", y: 0.46, url: "", launcher: true }
  ];
  // Logo của bong bóng chat (ảnh người dùng gửi: logo Δ Delta Store), đã cắt nền trong suốt,
  // 192x192 PNG 128 màu, nhúng base64 để script không cần đọc file ngoài.
  var LOGO_B64 = "iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAMAAABlApw1AAAB/lBMVEWeXNxkLp/g3fXnZZzb7Z6dX6msm+LT62XqmaAuHlrZYt1sUaS29V2eN9" +
                 "RsMdXg4/SRM67znXLhmtTg5evh5O+y5Jun4N6gl6FRKHH3dXLV5a+imaN1W8uzsvCunNFp3KV1dHkeGDdonqNgUnanpbA7JYyOc6PWsdiyo85z" +
                 "mNLmrO2qVnlwXpN/f/8jI23KsN5iU3Kuda+rmHssFTpta61iHmkxUWOy4+ejl67T5bH1sbHj+7GMc6d40c8AAP8A//+t66rWsrL/f//IOuq10a" +
                 "e00K10YZJjV2+0yNT//3+ea9G5zNOcd8b/f39KOGN///9RLWb/AP9w8XoiGjvCPaQ3JEv/f79//386MVPF+TJQhHVePIy/f3+LMH05loV/P7+K" +
                 "eHq++y///wD/AAC/v38gRDhVqv+De3E/UYV/fwBVqqoA/wDNuLaq1HF9gXd/v395qaCdcsCLiX+HgX0AAAD+/v7SuPTWxvbLp/JSJozGmPH7aH" +
                 "dIJXazh+2QN+85JmsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
                 "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYWffsAAAAgHRSTlP+/u7+9vn5/v39/vf+/v" +
                 "4e/v75nlz6+/H3/p+Z/gqg/Qjy/esR/qKiX/4K+6QCBmGhDPcMBw//EWNnBhVr/wEBCZoC/5xoZGibAgVnpgJhAqsB/ab+rQQCW/z/qgT//wSj" +
                 "/AEBBP8DY/8CAwFiEnwEv3Z8sQAE/v3+/v7+/v7+/tq6a10AACfCSURBVHja7X0Je9tGknYDRLdAQhJoABQgXqFEipJlyVJiJ7bHHttxfOSaJD" +
                 "P7ZZOZ2Z2d3f3u+wB4yKD517equhsHRUryRP6e+Hlc1m2KrLffurq7usXi91zYBwAfAHwA8AHABwAfAHwAsFo6nQTk/QWQlD69ZwASGPzY9YPA" +
                 "d+NO8v4BIJUDkySAb5P3DEASJwGpP8YPfvCu7Ii9M/1dnwbf4x5h8N13w8E7AtBJXBz88WjEbXs0HiOEd4PgnQFQ+nu2XfFGI0QQxO57AyBB7y" +
                 "X9QxMATCQC9124wTsBkKABof6j0PcqFdubTBBBkLjvCQA39kn/ifffTa9W8SqEgMJp8j4AOAYCQP/JZPLI91itVrH52dlEWdH7ACBBAmD8J6Jp" +
                 "MvZmo+ZVamfoB5gOkl8/ADeWBJydDYEAtrFRq3mSgncRStk7GH/0YBj/M970Qf/NDbQiJm3oPWBAR6DJmWj5LfZmc3PzDVLgKQquG8H1A4hjSc" +
                 "BkGDQZA/2RAg8oIARBkvzqTUh6MBLQJQJKFFx7OmbXbkGSAPRgRcDmmzfgBR5RYJqduPMrZwBcAPVnreDbmiLgDVEgpBdcsx+z645AMAlAAma8" +
                 "eT8jQFKg/dh3j5NfK4B7VMSB/h5vNr+VHvCGpEZ+rALRdU7PrpkBiqGjszMRNlvKg9mbMgXgyMGv1YSSIJYGdMatZsGAQDZqeSg1A/f6MjK7Zh" +
                 "cAD8YQGjazEKoAEAUzVdNdYz67TgCuqzxAnCOAKKjVNAWmf23BlF23A8giAgjYLAHYQApqnGkA7q8RAFTRigCs4soEaAo87QXX5QR/O4BnvdK3" +
                 "j5NEFxFh60G3oP8G/MMPG0UK3EEBwF2Q3nUBSB5f7Rd7S9fhFAEnM7Y4/hsb2gtoZpM8eUcMPCuuoCXuYLX+LsTCIgOu6/sEAAyoe86AEAF6Ad" +
                 "PZLP/d3pOXIHfjT1d4lpQrM+BeaQ2wl7hi7GeVJbwA6KQ8oOXvnydA2pCHczMZSbNc0IsHjmEYYXx7mfq9FYyvAECBxO0c49e/T5JOEAyWoxnE" +
                 "wagAoAPW49NKBOSwpsoBb0qCAJjnaQp80w2kUr340JkaU5HcTZLe02TRMDMGOlcB4GIt48d30STg/dRxOvFgBYDx2H/satxyGVcSYAEBb5YI2h" +
                 "BQwGidi6pSxUDHmU6nYdGZslc5bIVKDpYrUgbw7BmtyIJ9JviWnPb7B4MVbtA5CNzjQgDNQ2hTZPozJRoAUlBTXgCMJfH35E1gQo7oDAb37gWD" +
                 "0vgnAXccp9/vR5E4uQIDSeyZNor7cc+FXzy1/lP/Y+LjkgyWmH6ARQToH1pdxnL9Z7OZhrBBCLCgUMtcML/sKMN1XY+JMGw0Gi/i/6We9vDrTh" +
                 "jyV0MkgYPguF4C4F9j1P7Gto3P2q9WT81WdSWAfNOFSqC8iFAEgNZnAsYZqBnNCIKkgIlCQaFs8HHsTthMhI2PGs/jp7lFc+cRDIxlgVa3uBi6" +
                 "VwJgWTfs/eHpkHPntDX47ko1RJIZUNg8yPQfBW7QFUJ4MJM8QwRIBbox0zVdoFS6iwAYE8CABtBxB60W53dA/bW1GzdsmxvOslBUAvA7CcCu2D" +
                 "zilQo3qlfKNomb6BAaYhUnAcxM9xEXDMnnzDPNmUQAXsxkVWrmewYdAjATz9GE/quy/9Dh98EnQX8CUIn4stlo2Qd+4/oAoaKEp87BnSsUXQlO" +
                 "hJUBWZIAGGRzn0vtOa/XOUMEJGBEBQpgEofPMEi8M+9sDL6grWdwEvad+2A/a+vrGsD+oHdJGP1d7PqeBhBFrUfxx1dRH0xlgYBNYbY4BBcYcM" +
                 "/2atzg3EMOCAGbnaMAkkFwciJGwruP4XIwAPPnietbpD8BAHGcVvLpxZkYtfEyAFeqiRJX5QCch0EIIv2Z2XKceQrFg23aUEFMpwYgkBScEQVn" +
                 "k9LMhj46EDSHMmgkTv879N+1IoAoDS8tJdzf5QCcry7Q+/anJPDZDVxfFRGaAGbuO061WjUAgAcAjHRedbipEAAFDsvKap203MMEg/4w6T2LB9" +
                 "1H9z9/QP67tq59wAan5K2XC57Mzs9KbLuODhAZp/HVatzOgSyjiQASYXLUv5pC+QP610H/asq5f0b/O5kQBegFPnhBJwvGAGAqXLChFu83rWz8" +
                 "CQCNKTOqUXJZOR0nBw44XhR1B4PVQeh0hwS1rPYdB3cDIIcFylFB/zn+39ygCnSa4sMM1vXl/5uCtXVJlK+49+IjiLmtZPAxAHCsNTn+EsB2pb" +
                 "KtAFw6ocGY4kSRA6V0snIWkPSl7qhklEbRZDTBHKYI8A64I/9/igA2pnP6hjN/JCmAT46gQORjH0KeECkKIYA+ap8JANhWDPQX8vGSGVkCxphO" +
                 "HahHLzCbaKe6ozGkaTQBAlrWgRzgs4BzBQ4AwD9jrtCwjAKhq9KOm69QqJyfAVhX6t8oAHCC+HApgESW0NIPBt39gyVziGO3JZhA8SAvFmUyQQ" +
                 "9WBPj3mSHBzQ3QnoEPSzwO21cU+GIGFBAC38/rzOSwkwNYX5f2IwGQ/ghgYUHjbebEUDeysgio1fB9RiF0Xw7vJJAeLF0A5irgBJKCFPIZPUYA" +
                 "gDybJXF5GgsAnIIJgf43lP5sWnXMpSaUPHP3Pc/zk2cyr9y9O1gGIGFUUmb651+BBzfltzN/yFJlQAaksGmBAp0MZojAmenF3qQ0psnvE5EDQP" +
                 "UxiFYgGBhTHorlAH4Tu16lVvEuXDGDok3aD7x9C9LtCilAAXiw8gDPlQTM56Q6zFVyCqqcmxMJoCWYqkr9oPyqSS/pOv0HVq6/BMDAsQQQtgoA" +
                 "hItLAMRJNsFLMkw+bQeABz8QyoCGDLUH/af1Wp0A8IyCKRsGAgEINwulwEGysEA5Hoso+kSrf0OPvxC0x9NZAeBSBopx6dOvUSCJ+aaq4rpEwM" +
                 "w8AE9D/fdg5ImAAgWQj9mBN4NpzsjvZhSgFZUAdMamMFJuo/Lb2+jAHACkBrW9LAcw+L0Lkz3PUz6wmoNnyTFI8ixfDR1hEQQekHkwV+NvbIAH" +
                 "SwB1QCIRpIz7AgCIbiIYyygICm6AnSJjkUYcqgelfw18yRAjmku7v1+ayJ4lAYgbP7t6UHqSJGo/CatQTYDgKaiZgtYYQqfTjIJUB6Z9pECIe/" +
                 "fFjMtQCiVRaWUBWB0J4US3VGHMYQpRTVXPy4KNsCULbFdfDcXlaFkEqQw1MjkZEOqPIXSapinAicAbplFERgQlEU4fRTceUijFnT83dgsT1ARL" +
                 "q9HISQ1VVrJ6lALW0ei8BRUAHC4stV2q/b3kidwRJgJEXsTNafzrSECK1gQgohomhEiWRJ4pAIC4N+A6lPpPCi8t11jFyMDULQWeFA0IAbjx8f" +
                 "Us7qKlBmot0YIQBLGUiXHXSZX+oKfSnyAYHp8iAvgaKBhh8L0XH8mqdGT692Be8STPl9RrJDgYPkkaOVg60aJqvLIa/d1bddhC9vRNRQAUEQeo" +
                 "0mQckAGR/nWoNjQAcIkIUwJxAF7QDeDho24QOIwoMOWm2R0lHRedANQVumBMsdqVFnR8uALAW1p/gku5ci1OEgBP77tDh/KvYWxSCE3nUCZVJQ" +
                 "J0aZQomnN24iEFpvlKBiLMZa5b6lYgLxCq0oqcCY0/ucAKAFTKum9BgKvX4ljLsiCYohJDZ1pNSf9N5oHjZQAAQsQhq0mDMBgZ0VbDDP4MXjAZ" +
                 "bZH877/78e9I4oTWuUsiASzZJWfaflycdH5+hUl85gG+XIsbWlbzS9z8/Ri1hfRlYH9HjaP+GPudvvTjlPyYEHC2DwW1aDSs+3wGswPxEcquLs" +
                 "/v4BRVIoAyHSLtZJSNf7JiTgyZ2N5GAH9/xR3tRK3F4TTAwjkQTOI5GYnsT/GMCB2gOtduPI3QKxQCoGCMFFj+KdTnI7FbALCzcxv3qhY5kEsA" +
                 "nWcXAKhcCAA9PPke5gTHshQKJABxBAaUdI/6DmT7ep1GH8TLCJDpC70AKKhvEgDwY2GOt75sWOYDZ8YnQuw2Ptra3VHSO/ZprXU8zrWXjaerF3" +
                 "cRgL0KwJLwBElbAuC95v/8zjGgXpOCLWa4mWRgBpMIiAh0Y8NjCkHKWBB8+Q1QYL6CBDIRqJ9fyI/o1LjfABjGUnv872T10uIgdnEFuHXOB5LO" +
                 "4TNZA7m4iIzryH6A9i+3VIU4+LODC4ZlIQJSRYC0I0gOKfe4RACFtgA73LIggDmCC0GtRHfu3iZJ5Jpvh5abpPZYbCxvEckBwER+elTaqBqooU" +
                 "+wVMFCKfB1S7fpy8WsbEpTBgCVjx5/oqBKAKaGV6tvIAJnCqE0jsGLLesVVDqCsllxdy5JDmNXvVhA4bF34f4AAoAXGBYASOVdGm56Gvzk+66Z" +
                 "CZioAuBMjZLAaFcdp1otIMD6LgIKNjbbbccxpownXzdArGZfqIIi3zvOkOCLutlk+RIA1WmRAZim6tFeLuRiGOZAnDlWbVKm9AYpYDfXX6XjNP" +
                 "JqMN6IYOqwbvKcELQcpGCSUXDcGXRQvj6Um3Vxp3N4CN8fXmRCvcTFlJcD6HyVqz9WlpgZpPyK9D+T+qdlmac6goIHVLUtpUQBMtZuw/SWJy9M" +
                 "BGCdZhT0QMfjywLI8kz8uJyJH8ey/39seuVgLFWX8Q2G/4wAGPNc8zRKq4X4H/34g4NDH5FhTVOPELQ3weiAAmRgDSgQXNZ0UCofx4OTg4MTkI" +
                 "OT/f19c7x/ogSc8KsLNjjK09IOhWFlJLmUvtUzeuGk5yUDACPheQzrY4EIuIerI2wTXJkz94XVWF9bs/qhmtm4yWHS4WyFtJZttea10ODg4ECt" +
                 "Jrqy/f88AFBa610QXHhDN51XVdGQplX6BmCkaJmGXAXDuVlUIQrAlcGPQ6Rgfc1qAgU4OrRpFmSRbaMs7P/EX68GcCf5MYrAB27T+FMSAdXCq0" +
                 "i/H1UjLRT3EYCWakEQgCEpQAScHTSBAkDQCpmiAGK2WMVAVwO43VsWhfrgZRKAIoA5T62CgLc1Vop+DAhAOu33qxg2C56BzDhUTis/3tgACoau" +
                 "ZSEAqy+4nJolSbBVFuR4n8RdttddDKPpVAI4lu3bzDmCMNxUYl0m+VoyftdsnUZzGVAjikrpPIJUD3YUeTBJJ5OAUHrStHAJ12pxweT8Pv5y66" +
                 "NF2UrKC4SvXuVpTS8t9lx4HSNnAOyfwcu9TA64IxcPRRfEPxh0Bi98jeo5/muUmFFLshJDv8gDhCJ4l6FUWjVks4AoWEMKhNox+Og8APcQJbkA" +
                 "APzg5++++66XrWvILAueF4wzG5wteu+WkCx/6X9zb2urCEMTATxgDTFVgUnmOdtWFMDE+cCXFDSGQp8xKAs8PRjW08v7hZLywgwCgDmUYzhdPM" +
                 "WQYZgtopCp7d435iINigerH2kWKEJRQYFGhE9nIAW0C2N90tK9yVBKBwEkMDdJVjQLLXFi2ra7fftxAQBMFmu8agAEPxCzHMCspD2Q8OU337zY" +
                 "MsvKayEIt0qGBAhsT8X6usEe+ZbE6mQU/OKeOVf2jk2gxqzuAATnqBP4lAEwWBcsqHvQ/fLpi+YSxQsQEEO/mOOwJLIVAoMxX1MQUkMd1tXYC/" +
                 "XkCb6TJG8PwFcN0DWDwje4QqsTKMlqxiSAubdlYjPGQjxaP8dCmNkReYTKxxBMDdZCCsp+/DZnDNjqDmiwIV6T+xKYSvnRsNV9dOfOndt6i7jX" +
                 "IrnfKsjzBxB5F1CQHZ2m01wi9GNyA8hmgXwsUCDkMtdb9fUuXZk7jqEW8nDJB7wAdxrRWo3yrpgsEUoif/jno6P7+75vYXxUQrz83ygHkHKzkh" +
                 "nRMLAkTKBAVqWBe3z8SwA8jdE4AjcYC+4ZuN2ez3Y3L5IchXP0KPAzGtZw09pqRcYCBQxDaZ0dqA09KOm4Oqfyyxh4GsupQNzZJwQsm7DL3qvN" +
                 "S1FM0W2OukHTUoNLrvL8h5wDbpIRgeAyl3rULUFVabED4W/0gQSncsFhnOzzmmdEhODC0X9TqrqgzDEi5OIl0YCByMTOjQenuRHZlgKAobSpEP" +
                 "xVUWDeuzIHbHUreozz6hHHJQawIuqkNOQYn9dftdhvZBN8xo0IaTgIZJCCUh9Xkk5pWoPvfZ2PNyibSQDox2picNWV5uUAfsJfv4dTem/CuVeD" +
                 "CRURkDtsafSxwenN+fUJHqUQu4BMAgDMmuaDn9Wk30i5ValTQQEUDIGCNTKifaRg9BantVYy8D0uQJsmTHoZkUCTQmMRwUaxufL8AgtHFg6oqR" +
                 "SeDhBYD36QAKQfy4mKwbnMZutW+CrUE4Nz63CP417/tHf17nV5JhWnvYwDhAqXryvVr1MnHFuY/amZUxGCETm8m/h+AvNZTJBWM8J1LQRQokBn" +
                 "s0/u016S6bv++Y323ssjrJa/KtZu7JLzDIRghs1vNc9TrVC4COnZXlHwJ/SjWgVb5DaKJECyzTO8ZT1PcaeD/NjmdVkScXZfFhRr1quWmhiszG" +
                 "bJVbeYEnmsFs/0eDPVv6f1Xy2Ep4gBEQzdj3vY3Ig9iJgPJJl9ywYaAQMvhNJPToRYmQzu3o3jh3GAUSGALy7bI8MXJARIgqxHCQXOfRcWIXCq" +
                 "IsVwOAcUDHf5VPpABNTl41MTmdUnBoxpGtoVTruode4RBWhEf+3KQ4v+cjdOvkpo8te8AoDj7HIIWsCaSSkuY02XSxpBWSacaT1H0Ep6ATXhYl" +
                 "JI1QIk+rHcCK7nFIQww5c13dJs9jR2rfU//hEAfHX5LmXiquUtuYhFbR1C9C9UXm3O4/qzMKbSoXnVAT8wTdXFZ7UUAvRjtZVd91qagk/k+W+k" +
                 "4HgFgH/+5ysBSOJAri9qCHIdtGos03t6bn0XILSnVEhhnxJ76ZqqSAUjWqSgklOwFmJVKmu6JW6AANb+eDUA2fpwYZUOCVgY8eXCOczlZoIQsM" +
                 "3p3GEDX7YhQnUapnq3zLQzCh41cwr0cnVnBYArmhBWRfcyCLQcuuXMS+NOuxXyc0HCkFPHvMNm2HLANqbzFMpmU5Wna9YP6oGRrY0IMssDRYEd" +
                 "0lrpkl1tlH+fNKUT/+aKO/UAISdhLKr5wGO7IqqZa18HgR/csmw7pK5/py2gFoTqbl41xH0/A6C9YOpoCir12jCjwFZzM3fJaug/xE37xg3bvz" +
                 "IAKCrcDECBAFAe85nt1cvqh7TIdeOTHEEK05Y9bN0N9ASB8rE0orBAQUtRYIWeWq5eUlf/Q/z5WwKQTSkEYLxbVXHyh1em7wcev2VnBKD+t8Js" +
                 "hU4jcNjcQCeozuUKhAqW2tchm52jYO0TW4fSeAmAfUyYbwHgiauP+GxJD46i0yZuhD4aOlHFK47/rWK76rrmgEEMkhRoANYyCiChtdTczLqFx7" +
                 "VoanPudi4AgA/evzqAe7ECINCAYPBb2NcctL7lUZXrzes62U+p3XZ9/RM6/GIwp8rae0jBfWVDltnUbmxEBQq4nNmsA32epmBRPtYA/v6qTvy9" +
                 "6yv9BTbp/hUXHYLOEBLCTmpX8vEHc1orA1AIHAGhCDcRnKEMNOvWg6CVJQxeNKJCNqOq1Dx3dvrtAXRUQSFwK+YUCyk/6QoR7eyUCSiPv8RACB" +
                 "wGRuTsVatzfl8BgBSvbQirUgXg31WIAvxNG/xY3kq0ePT4rQG4qqsAkvA8ain9Jxxbp6OS/vbaeblhEwJh7KENVZ2QbGTNCg7cvlHw4+1zoTS0" +
                 "1dQG0tnxAgCM3ftqT/5SAPq2KcjB81MqxZoBcIGt92nmwRQ/raUAbDSidrvqgA3tONy1KIqeiGSYZQ+Y4G9njtxSFFAolXf6lCn4p7gL86D6VQ" +
                 "EkuqtjMnH+34L+ZQ9eRoA8P4V+bMwdAIA2tIabYiejE9soUvA6MyJLNq1DNgvVxCBZBLAJ8/MrAkiO1THzyYQ/t2iNMFH6V40K6sB1AlsOAA9F" +
                 "4ezTqSKAKn/UxGd5sD9qfc5zCkLrxmvNQUsxiflYpeO71IlWALC52b4qALlZgxctNOVGWdBV+kdlD7atVQyAXXDMZrhQjNkYg9jkbBgg9DyUZg" +
                 "DQj2UmhGyGcajcmBx/GnfxV7rqtAFbFTvzQ4bygFVD6u+fnEn903rFLqYAe5n2qnGbcsGeBODi5tPhaMbMnAFcY1lGgcfxtILX+u7Vzz///Ert" +
                 "0tyOsZCaXgIgPyYsL7oA/ddoozIQFH+q8wUPgBxwAzSmN/iX921nNjRHAOgElvVwfzLjXggE1BUJJT/WG4ZQZ+VNUzvVwdsAcN34e6iBYn1Eso" +
                 "HbWI11MKBZukMdWHWvEuX6w0z/Ri4L83y0IdaeoxJVfrdpPTzB06GeLX+1vuDHlUpYoCCNFISdnbcFgH2ovrpo5LmqAJoHwtmRRwMqigCpREn/" +
                 "ZQAc7F/fwWQc3D8YCQ3AUADIjzWAivYnCKW6bWqnAOBl5BhRT21UXrgupBorw1DXYAHHswFGSj0PBf3rFy+1AAIo51ALSGVxR+64eV69XsMFmL" +
                 "r244IRZQBC8gKvdye+08u7Inw/O2LFLjjr4MsAxEB/uQNmtfBsAM13K3IaoPSvVy5WH2tSAgCp7Klss2ahR5OfzIp4bkS8QEG2g79iZYtdtKyl" +
                 "T3iuyy08q+lw2m9CAooGhIXccuFacgCJbNRnwiYHzqZDqQV+/Pp1iYJ8YlC6r7TX6fQuA5BflAIOvE6bkI3mEUurchaM8zAYPT2CFzKApRpUE/" +
                 "IwGcRR1cwRehI+2JKoM86MU6DgtUJQ9GMoieQth523WZ3ON/qIAARgPQcC1JIDEECXvWAXXx3ergQA40kkfAXAVlGoNsImKACAofR1RoGVpXK1" +
                 "5+EGSxGwixZG6a4sqX9jvWEdsWhq0B6BbRfMByqremYq+OJk9GWpG21jbzrFqb060soqdvYMyo/7RMGCH0NBoY5rBclbAKCbIpQBNRrUBwEe7F" +
                 "QN2uVQHqDUx22ibOW3LFp9AoC+MzfEmG0y3JKybf37+BExpC3Ix68X/NjOKVi6XM2WHx7o5B7caHyJACzwgOqUdpjqNuUwenkFoHKR/SAQo03Q" +
                 "AcCoTTfPFQEQCBVKt8+FUj0x8F23cOLv7sckHaaOosvzB2UDIgIsC/RHAC1O2zJvNkHbjADVDSYBZHmorL0GwDZxHUgIeW+b9gHJAO4TcAylN7" +
                 "aVH+ShVFGw4sZYpoJ+6exAJ87PaFsvxBa2aSMBBu4obagcRrzrfrYl5pPpTja+2W5jpx8AmG3Km27sinIh+QmX7p0IQql25IyCG9ncrLjY2x1+" +
                 "iw1MB4zs5zdQN/Eff/yxlAIwBzes590tsdVtmI+YQfq/gdGuS/1LApMRkNwt6+jNPHNS0B9vvAEAjDYz8RrYzIQ8CEIQCMCziqE0z2Y2rbEUTz" +
                 "DdjoU+3k6t6/tA9i2oVL6jjq2Oq88GhJb1DfWlmM0/M6n/hvTg+gKAWq2yWrChQAIw2gCAltwJgHQhyAKEQ66Vbr9eoAAn1nLbyT8+B0BkAGxe" +
                 "japD+B950QgSAB5sPRBjIOCF/5JNDdoMrssQurFAwBdgEkuMXwHAfmO8GKNtMKU/AdBPoj/VdSgtU7CGa6U0PU7y4+vdBQBgQgDgFQDoPM5zsN" +
                 "Xs4mGXA/c+uCH53oasQrX6aA0KwAVegG1BJJtGtg8rg5B6jhwAzS51TaQOtGIs5eXdY7rUkZp/GJ0Eb0Vp6ryUUcgN/CyEwvwFpRNzZUCMe0iA" +
                 "VP6cqB0l3VUhdyBRM7B8IQHUmCbAJvXLe7R1DKVoRIWyGsrztU8sfjbyIBUcHv4G5OHD5GExCt2Nh1ClnAa+7/b+hQ54qlmMJECIwX3sz8sIQI" +
                 "dkq9RfENlSIxQA3CvILSg/Tk2HjLGBCAZnCKG08jqnAAFgKB0hgvLRjMPD5FgxgACwdy++F/coB5/NoAhqHNCmUtclI9Ae3G6XEMz09p+3RCQG" +
                 "PmJyDmBkKGEgHPXr1ISHHe0kTtQEBJoCNTe1bCuEWYFqCJS2o/IyArid9KKof+r6/tMedTTIIqgBKYC29XwIoRvUDQEEOE67fbPceym25Fee6e" +
                 "2b9DImNtqiKUKlKRhvkYZsxoxMf9vGUwNluXmTEOBCXe7Gco4HCLgaE93YpsprpprtD7Nl7A4AmBABz7t4QJIJP/NCIMBp37x5c+vqAoodxeEE" +
                 "CThzCgTYqH7pkb+V49B2wtwLNABMyJxCtZ67Wr7cKGb5fRfJvQHdKoYnbMUMb9oh/ZkpuI4iNhDg7II4uzd3f6tkQYvf0luuPnN6jyQBomRBDI" +
                 "ccHribCwwNAihUpRrADeuGxSs1FaipBUnt5OvW4+NsivMfZRUaggGR/mJMBGC8QA92bu4ihD/Be2PrI/yi0Xd25VE8/FTQnkYU9I8FrkLMRkze" +
                 "lKctSGyFf9n9y0d/+UwK/upNpy3a7X4zmxhYVrZSABSgBZmff06t3M0kSc6X0+7Dh7IMnR3pI8JsTN2dbxAAhFDHcJwqKI8F9u5uGMIXYb+/C+" +
                 "Xe1lb/s12puLlFPcMwxKD/pzGuQsxmkzFaEKNuFhwJxsXWLoJWaIkB8DDs8cxygZ0DAArUSRs1L/5v5+YDn8ZD7nDqoXGaltJfTDi8Jt2VSDls" +
                 "ugcEfBbu/ulPjT99ttvfaTT+A45fAxGAgDq7qo1agE8y5ygZjCfYoWAKqT/21+CiHjBAndENGPrGVl8fOcNDFPkiUQmALTdfsSr9l3iwZFXi09" +
                 "iRCYUZeM3FLCPgjSzXoAqF8aHIs7UbymEL6W419R2NI3aEN8JGuCUg2Dot83/4I9R/7OPNBBt4zpLJZHJzi1oL+5995sD7rggFvFE3Z99Sd5EU" +
                 "TQiygVquxjsEkmUzMgCgmrKPLH3RCxgx6I4IwG5xww5egGbnuwJtaUtUHbSZ3VBsfVb9DN+cXWX92P3+wnwRjPGczShwcMMbW70Yh2CM8XI3Ow" +
                 "TiOGFA3TiUEJxTvUZkW8UFM6vJJ7KoK/QEMgg7P/2EJwxd9577CG/twHHT94wgAWRAEMHwojQH1G4LgTzgWGEDPjXIy2bRPYClBe3wqGm9cPHg" +
                 "Leg/ZOqSAwMJwGAsz2v/5/F4vAUZg5r5BZ23iVqKARstaLtAQUtfvp1PL1n5VAfdUjBzLEvpPxFUrjHUH4sgCBI38XVAfwytiIGyGmYgldWEPt" +
                 "3n4GzokPamRkGP44luXJSscwhB8PCb5LLtm4axtxcKXKvZ28MY5GA5BBOzyrYtAWwXKThbXOdidNsIJGESF3OYBzlYLT6xEVOzD5xbT2F02ph/" +
                 "kADM/fjG8DIzpb46l5Wpbz2AJyT9B+BddKB+btSVB8igz8hTxFioJAYA5i2I/tugN+gPc+TtIgXhuSYKhn2dDRkPwBTUSlBTqg+zDxz9mkwfEf" +
                 "YC7U339vawwbjdNuClEQ/LG6cBhjz4QQ0HSv/ROMCzYXS9yhxvO6sYjgRwc8uhZ9K92G08k1kNKXttb4P6yEQBACAYqj6W3ITMxvr6H/7wB3VY" +
                 "hZru8bY7Kn6ZcOhvgOCfYrHCdJpOKdLtEYpCpxCt1sEP9tBFeNgK5ZEhurUBX430VzfegAFp/cUunS3Dp6qm8z26vSHqW5au4KAG3ZYi1d8GAE" +
                 "3dDPXsWAPAVc8/KAhb2GSpCdjcxJbRmlqlsawVx8harTActlryYtAGHXfCvQQLinec2flB/LHUHw/2GQbEgimOOoz70f3WsDVUQs378NJySY70" +
                 "h/rhdQZAfs5CaTY9ZnJzv9EgBgQUXVx5cBsIMJhspLTk/t4VjmJRSxOqT6EiwGvW8bTqlPSfSv11u8uDC05z0fhjVaogaCCWhRTgCoUGgI1gpn" +
                 "IB9ECw3hapbxhQ/pL+tlRfnrx6QGfKcKVOHjuRd3mtr2UHHuhYnMxR/tM4PjzCFR99XwkmQ4g2FEBbS7cF9Vk0Ewig+X0ZgaVDqT/I5wMwi3Tp" +
                 "0mtZRTe/pbOaUwcJqFXIHa1m0O12qecPP29tlU9dqdXTxnr5eB8Q/YjCT6SapFB/R9Y7xqmlOyrOn7uBMUUPfq2khEBnM12N/vTTf/kpjtVmgM" +
                 "BpTAtGH9yqihZU45+j9r6/L+juVn2GSRUOixA0BVJ9Mwg46a83AWj8wf4hdkK2tZZrT904JoXQ17mcp8Ds5NVoIv94EjZ6AwHOJt1mNGfOlNnU" +
                 "G3Hi6eykEGwtAljQAPdkzWAwhMpwGtWxhJOL8hVqrnMg8EZNa5X66wB9Uf/XRQqG6g+q0JyMldaicRozBOuhkz8Q4jy8DNH3JmdF7cmKvtTaLx" +
                 "s/BO0eDB0Ygkg2v0IFGpH+KvKmq/SnX7bP6Z9DAAqa6u+RZACyzQzBoQhyDPIxZ8bAiryTE1BfHX/DpchBp+M+lKftV4UiMLjg4Mgh9aOKpzqo" +
                 "/7GS648L6Za2/+z8qPxlMH6OF/++Pic5ApXN6LgWyxpSRmdEwNF0j24xmkwYpH4uZ2UzXB32g28ODuS9yg9h5gMS+GUJ4Cfd1svhEV4cCpUDDL" +
                 "pHN2TV6ngGAc0IsnSbUZlREhMmWiD79pBj1bVEfUQgQaiSSG15ZAyQAUEIxYyZspFwZH2gTyXJ8wKyfjt/HAtrSFlOYJMf/iStKvXtig3Dj3tR" +
                 "OP571GKK+tvndnHyxfnXFwpQoLKZD87LlAuQBTlW8wjbAUB9dQ9BsZW42KmrgJUWiCg6Ag55nxldVkLqVP4RvqSzxFKmoWXZK5Yh8eGvLxOiQP" +
                 "ajJU9YfvQQl+IegfFje/S8WpbCCRTqsdfJaIVMOVMLoHaF1ys1XudMNb/P8Doce+VCqlqbvoyCltDr7Uy31MirpvA2PUdeBDHHok0eltkorRyq" +
                 "lUx9aAyKsSJcqBeyy1Y87PNA9Y1MfdDftG9VLhMNorIKAdftaEydcxhNJjCNGTLB59W0uoPqy4M+6m8HFNc7cY75Jj8Ph7RAdSqvYaDfkn/0BC" +
                 "1IqS/PIZ8JcLPPsdfYvgKCC2RbUkB3njHcUJIWdOQHgk3nqRz9XH05pf/iiy9Qpy++WFBfQdjTogAosjhHPug+TxTBvUt1f30FCOjHqihFBuSG" +
                 "WPjNN5D1p3QX3J4+Z5XpjwBINpYA2Cyfz3qjzsLhTIdT9jujS0CgUr9cf4ngtXxbSQEkjhY1BLrscULL6SNc0tgzGN3k2r5k1ZxdLlQ7oO2A3u" +
                 "pSjTNWMp1Lgw0G/dfqTaex1+ojTvClEzC6hAEIaDt7e5vsOmRDMdLW6st7Wc6W7uFsl+eMVxaYm3XNAoCxACteYhObaBKGsWlcKItHK2V6ANs5" +
                 "0/fDwQss2cm3L5ELJ08PXkoTih/Trrxg1yiydDorqI+lrpetuDD+i6RLs9euoHKI6T9Eqs7s/XIRpPtZdjtcfkmRPJF29otfRdqlKS+ewzCaBP" +
                 "q02ERFu+wTPnhW+FH2ufjVguibfEbj8XjxSqhJ9hrqOeSzzMRMfkPJ4kyOgbpQeQYKeN7M0/tYZ3p0qDE8YdnO/Pm7eP5W0XcpnbvTSl/et1RI" +
                 "MVCNPmiYkxXjo57fPe6wrL0vfxH5pj6M5E/G2pYXxVz8xixoHuClbr68X6wIhB6En0YmGDK8wYdR4ZUvlLG+v8TH5S2mt40vvBDsbxG/cA+t+0" +
                 "ue38ONQ9ybkR/z0cEiQi+vX+/fiswPY5L03s2zy/ZFlt8Yf/2SH2XuJO/q6d/Z36n//yUfAHwA8AHABwAfAHwA8F7LvwEE7yn6cd75dgAAAABJ" +
                 "RU5ErkJggg==";

  var TAG = 0x43484154;        // "CHAT" - tag của view bong bóng
  var RING_TAG = 0x43484156;   // vòng trắng của bong bóng
  var BADGE_TAG = 0x43484158;  // badge số chưa đọc
  var WTAG = 0x43484155;       // tag của cửa sổ bong bóng (dọn cửa sổ cũ còn sót)
  var FTAG = 0x43484162;       // tag cửa sổ nổi (WTAG+1..+4 là bong bóng, nên bắt đầu sau)
  var KB_TAG = 0x43484163;     // cửa sổ bàn phím của cửa sổ nổi
  var LTAG = 0x43484164;       // cửa sổ chọn ứng dụng (launcher)
  var WINDOW_LEVEL = 1150;     // dưới alert (~2000), trên cửa sổ app
  var FLOAT_LEVEL = 1200;      // cửa sổ nổi, trên bong bóng
  var KB_LEVEL = 3000;         // bàn phím của app trong cửa sổ nổi (UIWindowLevelAlert + 1000)
  var LAUNCHER_LEVEL = 1300;   // cửa sổ chọn ứng dụng, trên cửa sổ nổi
  var MARGIN_X = 12;           // cách mép trái/phải (pt)
  var MARGIN_TOP = 56;         // chừa thanh trạng thái / Dynamic Island
  var MARGIN_BOTTOM = 34;      // chừa home indicator
  var TITLE_H = 40;            // thanh tiêu đề của cửa sổ nổi
  var MIN_FLOAT_W = 220;
  var MIN_FLOAT_H = 260;
  // Lý do / cờ của RBSLegacyAttribute (giống MilkyWay): giữ app không bị treo, ưu tiên foreground.
  var RBS_REASON_BACKGROUND_UI = 7;
  var RBS_FLAGS = (1 << 0) | (1 << 1) | (1 << 3) | (1 << 5);

  var st = {
    on: true,
    ready: false,
    scene: null,
    synced: false,             // đã dựng bong bóng cho scene hiện tại chưa
    bubbles: {},               // key -> bong bóng
    wins: {},                  // key -> { win } cửa sổ dùng lại giữa các lần bật/tắt
    byTag: {},                 // tag của cửa sổ -> key (tra cứu nhanh trong hook)
    pos: {},                   // key -> [x, y] nhớ chỗ cũ khi đổi kích thước
    drag: null,
    attaching: false,          // đang gắn recognizer: hook để lời gọi đi thẳng bản gốc
    sw: 390,
    sh: 844,
    orientation: 1,
    winLandscape: false,       // toạ độ cửa sổ của tweak đang là chiều ngang
    windowFollows: true,       // cửa sổ quay theo giao diện (không cần tự xoay view)
    locked: false,
    haptic: null,
    timer: null,
    ticks: 0,
    // ---- cửa sổ nổi ----
    float: null,               // { key, win, def, scene, host, title, ... } cửa sổ nổi đang mở
    floatWin: null,            // cửa sổ nổi dùng lại giữa các lần mở/đóng
    floatByTag: {},            // tag cửa sổ/nút -> chức năng cho hook
    keep: {},                  // bundle -> { assertion, timer, scene, pid }
    launching: {},             // bundle -> { key, until, poll } chờ scene
    floatDrag: null,
    floatAttaching: false,
    floatSinceTick: 0,         // st.ticks lúc mở cửa sổ nổi, để phát hiện app không vẽ gì
    floatFallback: false,      // đã tự mở app toàn màn hình vì cửa sổ nổi trống
    floatDirty: false,         // layer của scene nổi vừa đổi: dựng lại host view ở tick sau
    floatWait: null,           // { key, t: lúc bắt đầu chờ layer } cửa sổ nổi đang đen, chờ app vẽ
    floatTries: 0,             // số lần đã thử đánh thức app cho cửa sổ nổi
    kbHosts: [],               // host view ngoài (bàn phím) đang gắn trong cửa sổ bàn phím
    diagDone: false,
    kbWin: null,
    kbScene: null,
    floatSizes: {},            // key -> [w, h] người dùng đã kéo lại
    floatBundle: null,         // app đang được host trong cửa sổ nổi (cho hook isMedusaCapable)
    floatResize: null,         // { key, w, h } lúc bắt đầu kéo góc
    kbHooksDone: false,        // đã cài hook giành bàn phím chưa
    launcher: null,            // cửa sổ chọn ứng dụng đang mở
    launcherWin: null,         // cửa sổ chọn ứng dụng dùng lại
    favorites: [],             // bundle ID ứng dụng đã ghim
    recent: [],                // bundle ID ứng dụng mở gần đây
    listsLoaded: false,
    lang: "vi",                // ngôn ngữ giao diện tweak: "vi" | "en"
    langLoaded: false,
    langChosen: false
  };
  var logged = {};

  // ---------------- tiện ích ----------------
  function errText(e) { try { return String(e); } catch (x) { return "error"; } }
  function logOnce(key, msg) { if (logged[key]) return; logged[key] = true; log(msg); }
  // Lỗi trong callback after/every bị jinsb nuốt (chỉ ghi ở tầng C khi exception còn treo), nên tự bắt
  // và ghi lại dưới dạng log của tweak để thấy trên tab Log.
  function guard(what, fn) {
    return function () {
      try { return fn.apply(null, arguments); }
      catch (e) { log("ChatHeads: " + what + ": " + errText(e)); }
    };
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function responds(obj, sel) {
    if (!obj) return false;
    try { return !!obj.respondsToSelector_(sel); } catch (e) { return false; }
  }
  // obj.call(selector, arg1, ...) của jinsb nhận từng đối số rời, không phải một mảng.
  // Gọi phương thức tuỳ chọn: kiểm tra respondsToSelector_ trước, vì gọi thiếu phương thức
  // sẽ làm bẩn exception của JSContext (jinsb ghi log lỗi) chứ không ném ra JS.
  function call(obj, sel) {
    if (!obj || !responds(obj, sel)) return undefined;
    try { return obj.call.apply(obj, [sel].concat(Array.prototype.slice.call(arguments, 2))); } catch (e) { return undefined; }
  }
  // jinsb 2.4+ ("resident" engine): NSArray/NSDictionary come back as real JS values, but other
  // collections (NSSet, NSOrderedSet — e.g. FBSceneLayerManager.layers) stay wrapped objects. On
  // such a wrapper `.length` is a function, not a number, so counting or looping over it silently
  // sees nothing. Turn anything list-like into a real JS array first.
  function asList(v) {
    if (!v) return [];
    if (Array.isArray(v)) return v;
    try {
      if (responds(v, "allObjects")) { var a = call(v, "allObjects"); if (a && a !== v) return asList(a); }
    } catch (e0) {}
    try {
      if (responds(v, "array")) { var a2 = call(v, "array"); if (a2 && a2 !== v) return asList(a2); }
    } catch (e1) {}
    try {
      if (responds(v, "count") && responds(v, "objectAtIndex:")) {
        var n = Number(call(v, "count")) || 0, out = [];
        for (var i = 0; i < n; i++) out.push(call(v, "objectAtIndex:", i));
        return out;
      }
    } catch (e2) {}
    return [];
  }
  function rgb(r, g, b, a) {
    return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a === undefined ? 1 : a);
  }
  function clearColor() { return cls("UIColor").clearColor(); }
  function sharedApp() {
    var A = cls("UIApplication");
    return A ? A.sharedApplication() : null;
  }
  function classExists(name) {
    try { return !!cls(name); } catch (e) { return false; }
  }
  function numberValue(v, fallback) {
    if (v === null || v === undefined || v === "") return fallback;
    var n = Number(v);
    return isNaN(n) ? fallback : n;
  }
  function floatEnabled() {
    var v = pref("float");
    return v === null || v === undefined || v === "" ? true : !!v;
  }
  function floatWidth() {
    var pct = clamp(Math.round(numberValue(pref("floatSize"), 82)), 55, 100);
    var w = Math.round(st.sw * pct / 100);
    return clamp(w, Math.min(MIN_FLOAT_W, st.sw - 24), st.sw - 24);
  }

  // ---------------- hiệu ứng (CoreAnimation: không cần block) ----------------
  function anim(view, keyPath, from, to, duration, timing) {
    if (!view) return;
    try {
      var A = cls("CABasicAnimation");
      var N = cls("NSNumber");
      if (!A || !N) return;
      var a = A.animationWithKeyPath_(keyPath);
      if (!a) return;
      a.setFromValue_(N.numberWithDouble_(from));
      a.setToValue_(N.numberWithDouble_(to));
      a.setDuration_(duration);
      a.setRemovedOnCompletion_(true);
      var TF = cls("CAMediaTimingFunction");
      if (timing && TF) {
        var f = TF.functionWithName_(timing);
        if (f) a.setTimingFunction_(f);
      }
      view.layer().addAnimation_forKey_(a, "chatheads." + keyPath);
    } catch (e) {}
  }
  function pop(view, scale, up) {
    if (!view) return;
    try {
      var A = cls("CAKeyframeAnimation");
      var N = cls("NSNumber");
      if (!A || !N) return;
      var a = A.animationWithKeyPath_("transform.scale");
      if (!a) return;
      var big = scale || 1.14;
      a.setValues_([N.numberWithDouble_(1), N.numberWithDouble_(big), N.numberWithDouble_(up === false ? 0.001 : 1)]);
      a.setKeyTimes_([0, 0.35, 1]);
      a.setDuration_(up === false ? 0.22 : 0.26);
      a.setRemovedOnCompletion_(true);
      view.layer().addAnimation_forKey_(a, "chatheads.pop");
    } catch (e) {}
  }
  function pulse(view) {
    anim(view, "transform.scale", 1, 1.18, 0.12, "easeOut");
    try { after(0.12, function () { anim(view, "transform.scale", 1.18, 1, 0.16, "easeInEaseOut"); }); } catch (e) {}
  }

  // ---------------- hình học ----------------
  function angleFor(o) { return o === 2 ? Math.PI : o === 3 ? Math.PI / 2 : o === 4 ? -Math.PI / 2 : 0; }
  function transformFor(o) {
    if (o === 1) return [1, 0, 0, 1, 0, 0];
    var a = angleFor(o), c = Math.cos(a), s = Math.sin(a);
    return [c, s, -s, c, 0, 0];
  }
  function bubbleSize() {
    var raw = pref("size");
    var s = (raw === null || raw === undefined || raw === "") ? 52 : Number(raw);
    if (isNaN(s) || s <= 0) s = 52;
    return clamp(Math.round(s), 40, 84);
  }
  function baseOpacity() {
    var raw = pref("opacity");
    var v = (raw === null || raw === undefined || raw === "") ? 65 : Number(raw);
    if (isNaN(v)) v = 65;
    return clamp(v, 20, 100) / 100;
  }
  function marginX() { return MARGIN_X; }
  function marginTop() { return MARGIN_TOP; }
  function marginBottom() { return MARGIN_BOTTOM; }

  function currentScene() {
    try {
      var app = sharedApp();
      var mgr = call(app, "windowSceneManager");
      if (mgr) { var s = call(mgr, "activeDisplayWindowScene"); if (s) return s; }
    } catch (e) {}
    try {
      var app2 = sharedApp();
      var set = call(app2, "connectedScenes");
      if (set && responds(set, "allObjects")) {
        var arr = asList(set);
        var any = null;
        for (var i = 0; i < arr.length; i++) {
          var sc = arr[i];
          if (!sc) continue;
          var stt = 0;
          try { stt = Number(sc.activationState()); } catch (e2) {}
          if (stt === 1) return sc;
          if (!any) any = sc;
        }
        return any;
      }
    } catch (e3) {}
    return null;
  }

  function refreshGeometry() {
    var w = 0, h = 0;
    try {
      var sc = st.scene;
      var cs = sc ? call(sc, "coordinateSpace") : null;
      var cb = cs ? call(cs, "bounds") : null;
      if (cb && cb[2] > 0 && cb[3] > 0) { w = cb[2]; h = cb[3]; }
    } catch (e0) {}
    if (!w) {
      try {
        var scr = st.scene ? call(st.scene, "screen") : null;
        var b = scr ? scr.bounds() : null;
        if (b && b[2] > 0 && b[3] > 0) { w = b[2]; h = b[3]; }
      } catch (e2) {}
    }
    var winO = 0;
    try { if (st.scene && responds(st.scene, "interfaceOrientation")) winO = Number(call(st.scene, "interfaceOrientation")); } catch (eS) {}
    if (!(winO >= 1 && winO <= 4)) winO = 0;
    st.sceneOrientation = winO;
    if (w > 0 && h > 0) {
      if (winO) {
        var wantLand = winO >= 3;
        if ((w > h) !== wantLand) { var t = w; w = h; h = t; }
        st.winLandscape = wantLand;
      } else {
        st.winLandscape = w > h;
      }
      st.sw = w; st.sh = h;
    }
    try {
      var app = sharedApp();
      var o = call(app, "activeInterfaceOrientation");
      if (typeof o === "number" && o >= 1 && o <= 4) st.orientation = o;
    } catch (e3) {}
    st.windowFollows = (st.orientation >= 3) === !!st.winLandscape;
  }

  function isLocked() {
    try {
      var C = cls("SBLockScreenManager");
      if (C) {
        var m = call(C, "sharedInstance");
        if (m) {
          if (responds(m, "isLockScreenShowing")) return !!m.isLockScreenShowing();
          if (responds(m, "isUILocked")) return !!m.isUILocked();
          if (responds(m, "lockScreenIsShowing")) return !!m.lockScreenIsShowing();
        }
      }
    } catch (e) {}
    return false;
  }

  // ---------------- app: cài chưa, icon, số chưa đọc ----------------
  function isInstalled(bundle) {
    try {
      var P = cls("LSApplicationProxy");
      if (!P || !responds(P, "applicationProxyForIdentifier:")) return true;
      return !!P.applicationProxyForIdentifier_(bundle);
    } catch (e) { return true; }
  }

  function iconImage(bundle) {
    try {
      var U = cls("UIImage");
      if (!U) return null;
      if (responds(U, "_applicationIconImageForBundleIdentifier:format:")) {
        var i = U._applicationIconImageForBundleIdentifier_format_(bundle, 2);
        if (i) return i;
      }
      if (responds(U, "_applicationIconImageForBundleIdentifier:format:scale:")) {
        var j = U._applicationIconImageForBundleIdentifier_format_scale_(bundle, 2, 3);
        if (j) return j;
      }
    } catch (e) {}
    return null;
  }

  function symbolImage(name) {
    try {
      var U = cls("UIImage");
      if (U && responds(U, "systemImageNamed:")) return U.systemImageNamed_(name);
    } catch (e) {}
    return null;
  }
  var logoCache = null;
  function logoImage() {
    if (logoCache) return logoCache;
    try {
      var D = cls("NSData");
      if (!D) { logOnce("logoNoNSData", "ChatHeads: logo: no NSData"); return null; }
      var data = null;
      // jinsb resident engine: một đối số mỗi lời gọi chỉ chứa trong slot ~1 KB, nên không
      // truyền cả chuỗi base64 ~14 KB một lần. Ghép dần vào NSMutableString trong SpringBoard.
      var MS = cls("NSMutableString");
      if (MS) {
        var ms = null;
        try { ms = call(MS, "string"); } catch (e0) {}
        if (!ms) { try { ms = call(MS.alloc(), "init"); } catch (e1) {} }
        if (ms) {
          if (!responds(ms, "appendString:")) logOnce("logoNoAppend", "ChatHeads: logo: NSMutableString has no appendString:");
          var CH = 600;
          for (var i = 0; i < LOGO_B64.length; i += CH) {
            try { call(ms, "appendString:", LOGO_B64.substring(i, i + CH)); } catch (e2) {}
          }
          try { if (responds(D, "dataWithBase64EncodedString:")) data = D.dataWithBase64EncodedString_(ms); } catch (e3) {}
          if (!data) {
            try {
              var da = D.alloc();
              if (responds(da, "initWithBase64EncodedString:options:")) data = da.initWithBase64EncodedString_options_(ms, 0);
              else if (responds(da, "initWithBase64Encoding:")) data = da.initWithBase64Encoding_(ms);
            } catch (e5) {}
          }
        }
      }
      if (!data && responds(D, "dataWithBase64EncodedString:")) {
        try { data = D.dataWithBase64EncodedString_(LOGO_B64); } catch (e4) {}
      }
      if (!data) { logOnce("logoNoData", "ChatHeads: logo: base64 decode failed"); return null; }
      var U = cls("UIImage");
      if (!U || !responds(U, "imageWithData:")) { logOnce("logoNoImageSel", "ChatHeads: logo: no imageWithData:"); return null; }
      var img = U.imageWithData_(data);
      if (img) { logoCache = img; return img; }
      logOnce("logoNoImage", "ChatHeads: logo: imageWithData returned nil");
    } catch (e) { logOnce("logoErr", "ChatHeads: logo error: " + errText(e)); }
    return null;
  }

  function badgeNum(v) {
    if (v === null || v === undefined) return 0;
    if (typeof v === "number") { var n = Math.floor(v); return n > 0 ? n : 0; }
    if (typeof v === "boolean") return v ? 1 : 0;
    var m = String(v).match(/\d+/);
    return m ? parseInt(m[0], 10) : 0;
  }

  function badgeReader() {
    var r = { icons: null, ac: null };
    try {
      var IC = cls("SBIconController");
      if (IC) {
        var c = call(IC, "sharedInstance");
        if (c && responds(c, "model")) r.icons = c.model();
      }
    } catch (e) {}
    try {
      var AC = cls("SBApplicationController");
      if (AC) r.ac = call(AC, "sharedInstance");
    } catch (e2) {}
    return r;
  }

  function readUnread(bundle, r) {
    if (!r) return 0;
    if (r.icons) {
      var m = r.icons;
      var sels = ["applicationIconForBundleIdentifier:", "expectedIconForDisplayIdentifier:", "applicationIconForDisplayIdentifier:"];
      for (var i = 0; i < sels.length; i++) {
        if (!responds(m, sels[i])) continue;
        var icon = m.call(sels[i], bundle);
        if (!icon) continue;
        var gs = ["badgeValue", "badgeNumberOrString", "badgeNumber"];
        for (var j = 0; j < gs.length; j++) if (responds(icon, gs[j])) return badgeNum(icon.call(gs[j]));
        return 0;
      }
    }
    if (r.ac) {
      var asels = ["applicationWithBundleIdentifier:", "applicationWithDisplayIdentifier:"];
      for (var k = 0; k < asels.length; k++) {
        if (!responds(r.ac, asels[k])) continue;
        var app = r.ac.call(asels[k], bundle);
        if (!app) continue;
        var gs2 = ["badgeNumberOrString", "badgeValue", "badgeNumber"];
        for (var l = 0; l < gs2.length; l++) if (responds(app, gs2[l])) return badgeNum(app.call(gs2[l]));
      }
    }
    return 0;
  }

  // ---------------- cửa sổ ----------------
  function makeWindow(scene, tag) {
    var W = cls("UIWindow");
    if (!W) return null;
    var win = W.alloc().initWithWindowScene_(scene);
    if (!win) return null;
    win.setWindowLevel_(WINDOW_LEVEL);
    win.setBackgroundColor_(clearColor());
    win.setClipsToBounds_(false);
    win.setTag_(tag);
    win.setHidden_(true);
    whenGone(win, "setHidden:", 1);
    return win;
  }

  function windowTagFor(key) {
    for (var i = 0; i < APPS.length; i++) if (APPS[i].key === key) return WTAG + 1 + i;
    return WTAG + 1;
  }

  function ensureScene() {
    var scene = currentScene();
    if (!scene) return false;
    if (st.scene && st.scene.isEqual_(scene)) return true;
    st.scene = scene;
    refreshGeometry();
    // Màn hình khác (iPhone Duo): đưa cửa sổ của các bong bóng sang cảnh mới.
    for (var k in st.bubbles) {
      try { st.bubbles[k].win.setWindowScene_(scene); } catch (e) {}
      placeWindow(st.bubbles[k]);
    }
    return true;
  }

  // Cửa sổ của lần chạy trước còn sót trong SpringBoard: ẩn đi.
  function cleanupOldWindows() {
    try {
      var wins = views("UIWindow") || [];
      for (var i = 0; i < wins.length; i++) {
        var w = wins[i];
        try {
          var mine = false;
          for (var k in st.bubbles) if (st.bubbles[k].win && st.bubbles[k].win.isEqual_(w)) { mine = true; break; }
          if (!mine) for (var k2 in st.wins) if (st.wins[k2].win && st.wins[k2].win.isEqual_(w)) { mine = true; break; }
          if (mine) continue;
          var t = 0; try { t = Number(w.tag()); } catch (e5) {}
          if (t === FTAG || t === LTAG || t === KB_TAG || (t >= WTAG && t <= WTAG + APPS.length)) {
            w.setHidden_(true);
            w.setTag_(0);
            try { if (responds(w, "setWindowScene:")) w.setWindowScene_(null); } catch (e) {}
          }
        } catch (e) {}
      }
    } catch (e2) {}
  }

  // ---------------- bong bóng ----------------
  function defaultCenter(def, size) {
    var half = size / 2;
    var isz = interfaceSize();
    var x = def.side === "L" ? marginX() + half : isz[0] - marginX() - half;
    var y = clamp(isz[1] * def.y, marginTop() + half, isz[1] - marginBottom() - half);
    return interfaceToWindowPoint(x, y);
  }

  // Dựng phần nhìn của bong bóng (view + icon + badge). Không tạo cửa sổ và không gắn gesture:
  // cửa sổ được tạo một lần và dùng lại (xem syncBubbles), để không tích luỹ whenGone.
  // Bong bóng kiểu chat head Messenger: nền trắng tròn (vòng sáng), icon app bo tròn bên trong,
  // đuôi bong bóng nhỏ ở góc dưới, badge đỏ, bóng đổ mềm. Không dùng ảnh sẵn nào ngoài icon app,
  // nên vẽ được cho mọi app.
  function buildBubble(def, size, center, win) {
    if (!win) return null;

    var v = cls("UIView").alloc().initWithFrame_([0, 0, size, size]);
    v.setTag_(TAG);
    v.setBackgroundColor_(clearColor());
    v.setUserInteractionEnabled_(true);

    // Vòng trắng kiểu chat head Messenger: viền trắng dày, viền màu app ở ngoài, bóng đổ mềm.
    // Đặt shadow lên chính vòng tròn (có nền đặc) để bóng vẽ ra được.
    var white = size * 0.94;
    var inset = (size - white) / 2;
    var ring = call(cls("UIView").alloc(), "initWithFrame:", [inset, inset, white, white]);
    ring.setTag_(RING_TAG);
    ring.setBackgroundColor_(rgb(1, 1, 1, 1));
    ring.setClipsToBounds_(false);
    var rl = ring.layer();
    rl.setCornerRadius_(white / 2);
    rl.setBorderWidth_(1.5);
    rl.setBorderColor_(rgb(def.color[0], def.color[1], def.color[2], 0.95).CGColor());
    rl.setShadowColor_(rgb(0, 0, 0, 1).CGColor());
    rl.setShadowOpacity_(0.30);
    rl.setShadowRadius_(9);
    rl.setShadowOffset_([0, 3]);
    rl.setMasksToBounds_(false);
    v.addSubview_(ring);

    // Icon app bo tròn, nằm giữa vòng trắng
    var isLauncher = !!(def && (def.launcher || def.key === "apps"));
    var icon = isLauncher ? logoImage() : iconImage(def.bundle);
    var pad = Math.round(white * (isLauncher ? 0.15 : 0.11));
    var inner = white - pad * 2;
    var img = cls("UIImageView").alloc().initWithFrame_([pad, pad, inner, inner]);
    img.setClipsToBounds_(true);
    img.layer().setCornerRadius_(inner / 2);
    if (icon) {
      img.setImage_(icon);
      img.setContentMode_(isLauncher ? 1 : 2);   // logo: vừa khung; icon app: lấp đầy
    } else {
      var sym = symbolImage(def.symbol);
      if (sym) {
        img.setImage_(sym);
        img.setContentMode_(1);
        img.setTintColor_(rgb(1, 1, 1, 1));
      }
    }
    ring.addSubview_(img);
    if (!icon) {
      // Không lấy được icon: dùng màu của app làm nền + chữ cái
      ring.setBackgroundColor_(rgb(def.color[0], def.color[1], def.color[2], 1));
      if (!symbolImage(def.symbol)) {
        var lab = cls("UILabel").alloc().initWithFrame_([0, 0, white, white]);
        lab.setText_(def.name.charAt(0));
        lab.setTextAlignment_(1);
        lab.setTextColor_(rgb(1, 1, 1, 1));
        try { lab.setFont_(cls("UIFont").boldSystemFontOfSize_(Math.round(inner * 0.5))); } catch (e) {}
        ring.addSubview_(lab);
      }
    }
    // Badge đỏ ở góc trên-phải
    var bs = Math.max(18, Math.round(size * 0.38));
    var bx = Math.round(size * 0.80 - bs / 2);
    var by = Math.round(size * 0.18 - bs / 2);
    bx = clamp(bx, 0, size - bs);
    by = clamp(by, 0, size - bs);
    var badge = cls("UIView").alloc().initWithFrame_([bx, by, bs, bs]);
    badge.setTag_(BADGE_TAG);
    badge.setBackgroundColor_(rgb(1, 0.23, 0.19, 1));
    badge.setHidden_(true);
    var blay = badge.layer();
    blay.setCornerRadius_(bs / 2);
    blay.setBorderWidth_(1.5);
    blay.setBorderColor_(rgb(1, 1, 1, 1).CGColor());
    var lbl = cls("UILabel").alloc().initWithFrame_([0, 0, bs, bs]);
    lbl.setTextAlignment_(1);
    lbl.setTextColor_(rgb(1, 1, 1, 1));
    try { lbl.setFont_(cls("UIFont").boldSystemFontOfSize_(Math.max(10, Math.round(bs * 0.56)))); } catch (e2) {}
    lbl.setAdjustsFontSizeToFitWidth_(true);
    badge.addSubview_(lbl);
    v.addSubview_(badge);

    v.setTransform_(bubbleTransform());
    v.setAlpha_(baseOpacity());
    win.addSubview_(v);
    win.setFrame_([center[0] - size / 2, center[1] - size / 2, size, size]);
    win.setHidden_(!!st.locked);
    pop(v, 1.18, true);

    return { key: def.key, def: def, size: size, win: win, view: v, ring: ring,
             img: img, badge: badge, label: lbl, center: [center[0], center[1]], count: 0, animating: false };
  }

  function placeWindow(b) {
    try { b.win.setFrame_([b.center[0] - b.size / 2, b.center[1] - b.size / 2, b.size, b.size]); } catch (e) {}
  }

  function clampBubble(b, snap) {
    var half = b.size / 2;
    var isz = interfaceSize();
    var p = windowToInterfacePoint(b.center[0], b.center[1]);
    var minX = marginX() + half, maxX = isz[0] - marginX() - half;
    var minY = marginTop() + half, maxY = isz[1] - marginBottom() - half;
    var x = p[0], y = p[1];
    if (snap && pref("snap")) {
      x = x < isz[0] / 2 ? minX : maxX;
      y = clamp(y, minY, maxY);
    } else {
      x = clamp(x, minX, maxX);
      y = clamp(y, minY, maxY);
    }
    var wp = interfaceToWindowPoint(x, y);
    b.center = [wp[0], wp[1]];
    placeWindow(b);
    st.pos[b.key] = [wp[0], wp[1]];
  }

  // Hai bong bóng cùng mép (trái/phải) không nên chồng lên nhau khi vừa dựng hoặc vừa thu nhỏ.
  // Làm việc theo toạ độ giao diện để đúng cả khi cửa sổ quay theo giao diện hay không.
  function avoidOverlap() {
    var isz = interfaceSize();
    var sides = { L: [], R: [] };
    for (var k in st.bubbles) {
      var b = st.bubbles[k];
      var p = windowToInterfacePoint(b.center[0], b.center[1]);
      var side = p[0] < isz[0] / 2 ? "L" : "R";
      sides[side].push({ b: b, p: p });
    }
    var names = ["L", "R"];
    for (var n = 0; n < names.length; n++) {
      var list = sides[names[n]];
      if (list.length < 2) continue;
      list.sort(function (a, c) { return a.p[1] - c.p[1]; });
      for (var i = 1; i < list.length; i++) {
        var a = list[i - 1], c = list[i];
        var gap = Math.max(a.b.size, c.b.size) + 6;
        if (c.p[1] - a.p[1] < gap) {
          var np = a.p[1] + gap;
          var maxPos = isz[1] - marginBottom() - c.b.size / 2;
          if (np > maxPos) np = maxPos;
          c.p[1] = np;
          var wp = interfaceToWindowPoint(c.p[0], c.p[1]);
          c.b.center = [wp[0], wp[1]];
          placeWindow(c.b);
          st.pos[c.b.key] = [wp[0], wp[1]];
        }
      }
    }
  }

  function applyLook() {
    var alpha = baseOpacity(), locked = st.locked;
    for (var k in st.bubbles) {
      var b = st.bubbles[k];
      var dragging = st.drag && st.drag.key === k;
      var opened = st.float && st.float.key === k;      // app này đang mở trong cửa sổ nổi
      try {
        b.view.setAlpha_(dragging ? Math.max(alpha, 0.9) : alpha);
        b.view.setTransform_(bubbleTransform());
        b.badge.setHidden_(!(pref("unread") && b.count > 0 && !locked));
        b.win.setHidden_(!!locked || !!opened);
      } catch (e) {}
    }
  }

  function refreshBadges() {
    var unreadOn = !!pref("unread");
    var r = unreadOn ? badgeReader() : null;
    for (var k in st.bubbles) {
      var b = st.bubbles[k];
      var n = (unreadOn && b.def.bundle) ? readUnread(b.def.bundle, r) : 0;
      var prev = b.count;
      b.count = n;
      try {
        if (unreadOn && n > 0) {
          b.label.setText_(n > 99 ? "99+" : String(n));
          b.badge.setHidden_(!!st.locked);
          if (n > prev && prev > 0) pop(b.badge, 1.28, true);   // có tin mới: huy hiệu nảy lên
        } else {
          b.badge.setHidden_(true);
        }
      } catch (e) {}
    }
  }

  function syncBubbles() {
    if (!st.scene) return;
    var size = bubbleSize();
    var wanted = {};
    for (var i = 0; i < APPS.length; i++) {
      var def = APPS[i];
      if (!pref(def.key)) continue;
      if (!def.launcher && !isInstalled(def.bundle)) {
        logOnce("ni:" + def.key, "ChatHeads: " + def.name + " (" + def.bundle + ") is not installed - no bubble");
        continue;
      }
      wanted[def.key] = def;
    }
    // Bỏ bong bóng không còn cần: chỉ ẩn cửa sổ, giữ lại để dùng cho lần bật sau (không tạo thêm
    // whenGone, mỗi cửa sổ chỉ đăng ký một lần trong turnOn).
    for (var k in st.bubbles) {
      var old = st.bubbles[k];
      st.pos[k] = old.center.slice();
      if (!wanted[k] || old.size !== size) {
        hideBubble(old);
        delete st.bubbles[k];
      } else if (st.float && st.float.key === k) {
        // vẫn cần bong bóng nhưng app đang mở trong cửa sổ nổi: giữ cửa sổ bong bóng ẩn
        try { old.win.setHidden_(true); } catch (e) {}
      }
    }
    var builtNow = false;
    for (var key in wanted) {
      if (st.bubbles[key]) continue;
      var d = wanted[key];
      var center = st.pos[key] ? st.pos[key].slice() : defaultCenter(d, size);
      var win = windowFor(key, d, center);
      if (!win) { logOnce("build:" + key, "ChatHeads: could not create a window for " + d.name); continue; }
      var nb = buildBubble(d, size, center, win);
      if (!nb) { try { win.setHidden_(true); } catch (e) {} continue; }
      nb.win = win;
      nb.size = size;
      st.bubbles[key] = nb;
      clampBubble(nb, false);
      builtNow = true;
    }
    // Chỉ sắp xếp lại khi vừa dựng bong bóng mới (không tự dời bong bóng người dùng đã đặt).
    if (builtNow) avoidOverlap();
    applyLook();
    refreshBadges();
  }

  // Cửa sổ riêng cho từng bong bóng, đúng kích thước bong bóng. Cửa sổ được giữ trong st.wins
  // giữa các lần bật/tắt (mỗi cửa sổ chỉ gọi whenGone một lần) và dùng lại khi đổi kích thước.
  function windowFor(key, def, center) {
    var rec = st.wins[key];
    if (rec && rec.win) {
      try {
        var cur = responds(rec.win, "windowScene") ? rec.win.windowScene() : null;
        if (st.scene && (!cur || !cur.isEqual_(st.scene))) rec.win.setWindowScene_(st.scene);
      } catch (e) {}
      if (!rec.gestures.pan || !rec.gestures.tap) attachGesture(key, rec);
      return rec.win;
    }
    if (!st.scene) return null;
    var tag = windowTagFor(key);
    var win = makeWindow(st.scene, tag);
    if (!win) return null;
    rec = { win: win, gestures: {}, tag: tag };
    st.wins[key] = rec;
    st.byTag[tag] = key;
    attachGesture(key, rec);
    return win;
  }

  // Gắn pan + tap cho cửa sổ bong bóng. Target là chính cửa sổ, action là "addGestureRecognizer:":
  // khi có cử chỉ, UIKit gọi [cửa sổ addGestureRecognizer:recognizer], hook của ta bắt lời gọi đó
  // và đọc recognizer.state().
  var GESTURE_ACTION = "addGestureRecognizer:";
  function attachGesture(key, rec) {
    var win = rec.win;
    st.attaching = true;
    if (!rec.gestures.pan) {
      try {
        var pan = cls("UIPanGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
        if (pan && responds(win, "addGestureRecognizer:")) {
          rec.gestures.pan = pan;
          win.addGestureRecognizer_(pan);
        }
      } catch (e) {}
    }
    if (!rec.gestures.tap) {
      try {
        var tap = cls("UITapGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
        if (tap && responds(win, "addGestureRecognizer:")) {
          rec.gestures.tap = tap;
          win.addGestureRecognizer_(tap);
        }
      } catch (e2) {}
    }
    st.attaching = false;
  }

  // Gỡ hết recognizer của tweak (dùng khi tắt tweak). Gọi các phương thức không bị hook nên
  // không có chờ đợi nào.
  function detachGestures() {
    for (var key in st.wins) {
      var rec = st.wins[key];
      if (!rec || !rec.win) continue;
      var gs = rec.gestures;
      if (gs.pan) { try { gs.pan.setEnabled_(false); } catch (e) {} }
      if (gs.tap) { try { gs.tap.setEnabled_(false); } catch (e2) {} }
      if (responds(rec.win, "removeGestureRecognizer:")) {
        if (gs.pan) { try { rec.win.removeGestureRecognizer_(gs.pan); } catch (e3) {} }
        if (gs.tap) { try { rec.win.removeGestureRecognizer_(gs.tap); } catch (e4) {} }
      }
      rec.gestures = {};
    }
  }

  function hideBubble(b) {
    try { b.win.setHidden_(true); } catch (e) {}
    try { b.view.removeFromSuperview(); } catch (e2) {}
  }

  function teardown() {
    detachGestures();
    for (var k in st.bubbles) {
      hideBubble(st.bubbles[k]);
      try { st.bubbles[k].view.removeFromSuperview(); } catch (e) {}
    }
    st.bubbles = {};
    st.drag = null;
  }

  // ---------------- giữ app sống / đánh thức app ----------------
  function sceneManager() {
    try {
      if (responds(cls("SBMainWorkspace"), "sharedInstance")) {
        var ws = call(cls("SBMainWorkspace"), "sharedInstance");
        if (ws) {
          var m = call(ws, "sceneManager");
          if (m) return m;
          var w = call(ws, "workspace");
          if (w) {
            var m2 = call(w, "sceneManager");
            if (m2) return m2;
          }
        }
      }
    } catch (e) {}
    try {
      var FB = cls("FBSceneManager");
      if (FB && responds(FB, "sharedInstance")) return FB.sharedInstance();
    } catch (e2) {}
    return null;
  }

  // Scene của app: thử nhiều cách (giống MWSceneHelper). Trả về FBScene hoặc null.
  // Vật vừa tìm được có thể là FBScene hoặc SBSceneHandle: lấy FBScene thật.
  function asScene(o) {
    if (!o) return null;
    try {
      if (responds(o, "layerManager")) return o;
      if (responds(o, "scene")) { var s = call(o, "scene"); if (s && responds(s, "layerManager")) return s; }
      if (responds(o, "sceneIfExists")) { var s2 = call(o, "sceneIfExists"); if (s2 && responds(s2, "layerManager")) return s2; }
    } catch (e) {}
    return null;
  }

  // Trả scene cho một bundle: thử từng đường, ghi log đường nào trúng (một lần) để chẩn đoán.
  function sceneForBundle(bundle) {
    var out = sceneForBundleInner(bundle);
    if (out) logOnce("sceneHit:" + bundle, "ChatHeads: found scene for " + bundle + " via " + st.sceneHow);
    return out;
  }
  function probeAdd(txt) {
    try { st.sceneProbe = (st.sceneProbe || "") + txt + "; "; } catch (e) {}
  }
  // Liệt kê những gì có thật trong SpringBoard: class manager, số scene, vài identifier.
  // Ghi một lần khi tap vào bong bóng; mục đích là thấy ngay vì sao không khớp bundle.
  function sceneDiag(bundle) {
    try {
      var parts = [];
      var m = sceneManager();
      parts.push("mgr=" + (m ? className(m) : "nil"));
      var dumps = [];
      function dump(name, set, idSel) {
        if (!set) { dumps.push(name + ":nil"); return; }
        var arr = null;
        try { if (responds(set, "allObjects")) arr = asList(call(set, "allObjects")); } catch (e0) {}
        if (!arr || !arr.length) { try { if (responds(set, "allKeys")) arr = asList(call(set, "allKeys")); } catch (e1) {} }
        if (!arr) { dumps.push(name + ":?"); return; }
        var ids = [];
        for (var i = 0; i < arr.length && i < 6; i++) {
          var x = arr[i];
          var id = "";
          try { id = String(call(x, idSel || "identifier") || call(x, "sceneIdentifier") || call(x, "bundleIdentifier") || ""); } catch (e2) {}
          if (!id) { try { var app = call(x, "application"); if (app) id = String(call(app, "bundleIdentifier") || ""); } catch (e3) {} }
          ids.push(id || className(x));
        }
        dumps.push(name + "[" + arr.length + "]=" + ids.join("|"));
      }
      try { dump("allScenes", call(m, "allScenes")); } catch (e4) { dumps.push("allScenes:err"); }
      try {
        if (responds(m, "_ivarDescription")) {
          var desc = String(call(m, "_ivarDescription") || "");
          dumps.push("ivarDesc=" + desc.slice(0, 600).replace(/\n/g, " "));
        } else dumps.push("ivarDesc:no-method");
      } catch (eD) { dumps.push("ivarDesc:err"); }
      try {
        var iv = SCENE_MGR_CLASSES[className(m)] ? ["_allScenes", "_externalApplicationSceneHandles", "_persistentMapSceneIdentityToSceneHandle", "_workspaceScenes"] : [];
        for (var q = 0; q < iv.length; q++) {
          var v = kvcValue(m, iv[q]);
          if (v) dump("ivar" + iv[q], v, "sceneIdentifier");
          else dumps.push("ivar" + iv[q] + ":nil");
        }
      } catch (e4b) { dumps.push("ivar:err"); }
      try { dump("extHandles", call(m, "externalApplicationSceneHandles"), "sceneIdentifier"); } catch (e5) { dumps.push("extHandles:err"); }
      try { dump("extFgHandles", call(m, "externalForegroundApplicationSceneHandles"), "sceneIdentifier"); } catch (e6) { dumps.push("extFgHandles:err"); }
      try {
        var CO = cls("SBSceneManagerCoordinator");
        if (CO && responds(CO, "mainDisplaySceneManager")) {
          var cm = call(CO, "mainDisplaySceneManager");
          parts.push("coord=" + (cm ? className(cm) : "nil"));
          dump("coord.allScenes", call(cm, "allScenes"));
        } else parts.push("coord=no-method");
      } catch (e7) { parts.push("coord=err"); }
      return parts.join(" ") + " " + dumps.join(" ");
    } catch (e) { return "diagErr"; }
  }
  // Đọc một ivar bằng KVC (MilkyWay dùng MW_GetIvar; script không có C nên KVC là đường tương đương).
  function kvcValue(obj, key) {
    if (!obj) return null;
    try {
      var v = call(obj, "valueForKey:", key);
      if (v) return v;
    } catch (e) {}
    try { return call(obj, "valueForKey:", key.replace(/^_+/, "")); } catch (e2) {}
    return null;
  }
  // Kiểm tra một phần tử trong map ivar có đúng scene của bundle không rồi trả FBScene.
  function sceneMatches(o, bundle) {
    if (!o) return null;
    var sc = asScene(o);
    if (!sc) return null;
    try {
      var sid = String(call(sc, "identifier") || "");
      if (sid && sid.indexOf(bundle) >= 0) return sc;
    } catch (e0) {}
    try {
      if (responds(o, "sceneIdentifier")) {
        var hsid = String(call(o, "sceneIdentifier") || "");
        if (hsid && hsid.indexOf(bundle) >= 0) return sc;
      }
    } catch (e1) {}
    try {
      if (responds(o, "application")) {
        var app = call(o, "application");
        if (app && String(call(app, "bundleIdentifier") || "") === bundle) return sc;
      }
    } catch (e2) {}
    try {
      var ident = o;
      if (ident && responds(ident, "identifier") && !responds(ident, "layerManager")) {
        var istr = String(call(ident, "identifier") || "");
        if (istr.indexOf(bundle) >= 0) return sc;
      }
    } catch (e3) {}
    return null;
  }

  // Quét map/ivar: dictionary JS thuần, mảng JS, hoặc NSSet/NSDictionary/NSOrderedSet đang là
  // proxy (jinsb 2.4 "resident" chỉ chép NSArray/NSDictionary; các collection khác giữ nguyên
  // dạng đối tượng bọc). Nhận dạng proxy TRƯỚC khi thử for..in, vì for..in trên proxy không
  // liệt kê gì.
  function scanDictForBundle(dict, bundle, what) {
    if (!dict) return null;
    try {
      if (Array.isArray(dict)) {
        for (var a = 0; a < dict.length; a++) {
          var sa = sceneMatches(dict[a], bundle);
          if (sa) { st.sceneHow = what; return sa; }
        }
        return null;
      }
      if (responds(dict, "allValues")) {
        var arr = asList(call(dict, "allValues"));
        for (var vi = 0; vi < arr.length; vi++) {
          var sc = sceneMatches(arr[vi], bundle);
          if (sc) { st.sceneHow = what; return sc; }
        }
        return null;
      }
      if (responds(dict, "allObjects")) {
        var arr2 = asList(call(dict, "allObjects"));
        for (var oi = 0; oi < arr2.length; oi++) {
          var sc2 = sceneMatches(arr2[oi], bundle);
          if (sc2) { st.sceneHow = what; return sc2; }
        }
        return null;
      }
      if (responds(dict, "allKeys")) {
        var ks = asList(call(dict, "allKeys"));
        for (var ki = 0; ki < ks.length; ki++) {
          if (String(ks[ki]).indexOf(bundle) >= 0) {
            var mm = sceneMatches(call(dict, "objectForKey:", ks[ki]), bundle);
            if (mm) { st.sceneHow = what + " key=" + ks[ki]; return mm; }
          }
        }
        return null;
      }
      // Dictionary JS thuần: key là description của FBSSceneIdentity (có thể không chứa bundle ID),
      // nên soát mọi value; sceneMatches tự kiểm tra bundle.
      if (typeof dict === "object") {
        var n = 0;
        for (var k in dict) {
          n++;
          if (n > 4000) break;
          var sc0 = sceneMatches(dict[k], bundle);
          if (sc0) { st.sceneHow = what + " key=" + k; probeAdd(what + ".scan n=" + n); return sc0; }
        }
        probeAdd(what + ".scan n=" + n);
      }
    } catch (e3) {}
    return null;
  }

  // Chỉ KVC trên các lớp có đúng bộ ivar đã kiểm tra bằng otool; gọi KVC với key không tồn tại
  // sẽ làm SpringBoard ném NSUnknownKeyException.
  var SCENE_MGR_CLASSES = {
    SBSceneManager: true, SBMainDisplaySceneManager: true, SBSecureMainDisplaySceneManager: true,
    SBSystemShellExternalDisplaySceneManager: true, SBNonInteractiveDisplaySceneManager: true
  };
  function sceneViaIvars(m, bundle) {
    if (!SCENE_MGR_CLASSES[className(m)]) return null;
    // Giống MilkyWay: các map/ivar của scene manager chứa seed hoặc scene handle.
    // Chỉ các ivar có thật trong SBSceneManager (iOS 26.5/27 — xem otool). Không gọi KVC với tên
    // không tồn tại: NSObject valueForKey: sẽ ném NSUnknownKeyException ngay trong SpringBoard.
    var names = ["_persistentMapSceneIdentityToSceneHandle", "_transientMapSceneIdentityToSceneHandle",
                 "_allScenes", "_externalApplicationSceneHandles", "_externalForegroundApplicationSceneHandles",
                 "_workspaceScenes", "_boundScenes"];
    for (var i = 0; i < names.length; i++) {
      var d = kvcValue(m, names[i]);
      if (!d) continue;
      probeAdd(names[i] + "=" + className(d));
      var sc = scanDictForBundle(d, bundle, "ivar " + names[i]);
      if (sc) return sc;

    }
    return null;
  }

  function sceneForBundleInner(bundle) {
    st.sceneHow = "?";
    st.sceneProbe = "";
    try {
      var m = sceneManager();
      if (!m) { probeAdd("no manager"); return null; }
      st.sceneHow = "sceneManager.class=" + className(m);
      probeAdd("mgr=" + className(m));
      // 1) handle lọc theo bundle (iOS 26): so bằng handle.application.bundleIdentifier
      if (responds(m, "externalApplicationSceneHandlesForBundleIdentifiers:")) {
        var found = call(m, "externalApplicationSceneHandlesForBundleIdentifiers:", [bundle]);
        if (found) {
          var fa = asList(found);
          st.sceneHow = "byBundleIdentifiers n=" + fa.length;
          probeAdd("byBundle.n=" + fa.length);
          if (fa.length) {
            for (var fi = 0; fi < fa.length; fi++) {
              var fs = asScene(fa[fi]);
              if (fs) return fs;
            }
          }
        }
      }
      if (responds(m, "sceneWithIdentifier:")) {
        var s = call(m, "sceneWithIdentifier:", bundle);
        if (s) { st.sceneHow = "sceneWithIdentifier"; return s; }
      }
      if (responds(m, "allScenes")) {
        var all = call(m, "allScenes");
        var arr = asList(all);
        st.sceneHow = "allScenes count=" + arr.length;
        probeAdd("allScenes=" + (all ? ("n=" + arr.length) : "nil"));
        if (all) {
          for (var i = 0; i < arr.length; i++) {
            var sc = arr[i];
            var id = call(sc, "identifier");
            if (!id) id = call(sc, "sceneIdentifier");
            if (id && String(id).indexOf(bundle) >= 0) {
              var real = asScene(sc) || (responds(sc, "layerManager") ? sc : null);
              if (real) { st.sceneHow = "allScenes match " + String(id); return real; }
            }
          }
        }
      }
      // SBSceneManager: tìm qua scene handle. Có hai kiểu "identity":
      //  a) sceneIdentityForApplication:(SBApplication) - iOS 26 có phương thức này trên chính manager.
      //  b) identityForIdentifier:(bundle) của FBSSceneIdentity / SBSceneIdentityProvider.
      var SBM = cls("SBSceneManager");
      var identity = null;
      var app = appObject(bundle);
      probeAdd("app=" + (app ? className(app) : "nil"));
      if (m && app && responds(m, "sceneIdentityForApplication:")) {
        try { identity = call(m, "sceneIdentityForApplication:", app); } catch (eI0) {}
        probeAdd("sceneIdentityForApplication=" + (identity ? String(call(identity, "identifier") || "obj") : "nil"));
        if (identity) st.sceneHow = "sceneIdentityForApplication";
      }
      if (!identity) {
        var FBSI = cls("FBSSceneIdentity");
        if (FBSI && responds(FBSI, "identityForIdentifier:")) identity = call(FBSI, "identityForIdentifier:", bundle);
        if (identity) st.sceneHow = "FBSSceneIdentity";
      }
      if (!identity) {
        var IP = cls("SBSceneIdentityProvider");
        if (IP && responds(IP, "identityForIdentifier:")) identity = call(IP, "identityForIdentifier:", bundle);
        if (identity) st.sceneHow = "SBSceneIdentityProvider";
      }
      if (identity) {
        var handle = null;
        try { handle = call(m, "existingSceneHandleForSceneIdentity:", identity); } catch (eH1) {}
        if (!handle && SBM && responds(SBM, "existingSceneHandleForSceneIdentity:")) {
          try { handle = call(SBM, "existingSceneHandleForSceneIdentity:", identity); } catch (eH2) {}
        }
        var st2 = asScene(handle);
        probeAdd("handle=" + (handle ? className(handle) : "nil") + ", scene=" + (st2 ? "yes" : "no"));
        if (st2) { st.sceneHow = "existingSceneHandleForSceneIdentity"; return st2; }
      }
      // c) handle theo persistence identifier. Trong log MilkyWay, scene id có dạng
      //   "sceneID:com.example.app-default". Thử các dạng khả dĩ.
      if (responds(m, "existingSceneHandleForPersistenceIdentifier:")) {
        var names = [bundle, "sceneID:" + bundle + "-default", "sceneID:" + bundle, bundle + "-default"];
        if (app && responds(app, "baseSceneIdentifier")) {
          var baseId = call(app, "baseSceneIdentifier");
          if (baseId && names.indexOf(String(baseId)) < 0) names.push(String(baseId));
        }
        for (var ni = 0; ni < names.length; ni++) {
          var ph = null;
          try { ph = call(m, "existingSceneHandleForPersistenceIdentifier:", names[ni]); } catch (eP) {}
          var ps = asScene(ph);
          if (ps) { st.sceneHow = "persistence " + names[ni]; return ps; }
        }
      }
      // d) FBSceneManager (iOS cũ): sceneWithIdentifier: / _workspace (FBSceneWorkspace có allScenes).
      var FBM = cls("FBSceneManager");
      if (FBM && responds(FBM, "sharedInstance")) {
        var fm = call(FBM, "sharedInstance");
        if (fm && responds(fm, "sceneWithIdentifier:")) {
          var fsc = call(fm, "sceneWithIdentifier:", bundle);
          if (fsc) { st.sceneHow = "FBSceneManager.sceneWithIdentifier"; return fsc; }
        }
        if (fm) {
          var ws = kvcValue(fm, "_workspace");
          if (ws) {
            probeAdd("FBSceneManager._workspace=" + className(ws));
            if (responds(ws, "sceneWithIdentifier:")) {
              var wsc = call(ws, "sceneWithIdentifier:", bundle);
              if (wsc) { st.sceneHow = "FBSceneWorkspace.sceneWithIdentifier"; return wsc; }
            }
            if (responds(ws, "allScenes")) {
              var wset = call(ws, "allScenes");
              probeAdd("FBSceneWorkspace.allScenes");
              var warr = asList(wset);
              if (warr.length) {
                for (var wi = 0; wi < warr.length; wi++) {
                  var wc = sceneMatches(warr[wi], bundle);
                  if (wc) { st.sceneHow = "FBSceneWorkspace.allScenes"; return wc; }
                }
              }
            }
          }
        }
      }
      // e) đọc ivar của manager bằng KVC (MilkyWay dùng MW_GetIvar)
      var viv = sceneViaIvars(m, bundle);
      if (viv) return viv;
      // f) scene manager khác: coordinator.mainDisplaySceneManager
      try {
        var CO = cls("SBSceneManagerCoordinator");
        if (CO && responds(CO, "mainDisplaySceneManager")) {
          var cm = call(CO, "mainDisplaySceneManager");
          if (cm && (!m || !cm.isEqual_(m))) {
            probeAdd("coordMgr=" + className(cm));
            if (SCENE_MGR_CLASSES[className(cm)]) {
              var csc = scanDictForBundle(kvcValue(cm, "_persistentMapSceneIdentityToSceneHandle"), bundle, "coord.ivar");
              if (csc) return csc;
            }
            if (responds(cm, "externalApplicationSceneHandlesForBundleIdentifiers:")) {
              var ch = call(cm, "externalApplicationSceneHandlesForBundleIdentifiers:", [bundle]);
              var cha = asList(ch);
              if (cha.length) { for (var ci = 0; ci < cha.length; ci++) { var cs = asScene(cha[ci]); if (cs) { st.sceneHow = "coord.handles"; return cs; } } }
            }
          }
        }
      } catch (eCO) {}
      // g) FBSceneManager: tất cả scene (đường iOS cũ / frontboard)
      try {
        var FBM2 = cls("FBSceneManager");
        if (FBM2 && responds(FBM2, "sharedInstance")) {
          var fm2 = call(FBM2, "sharedInstance");
          if (fm2 && responds(fm2, "allScenes")) {
            var fset = call(fm2, "allScenes");
            var fa2 = asList(fset);
            probeAdd("FBSceneManager.allScenes=" + fa2.length);
            if (fa2.length) {
              for (var ai = 0; ai < fa2.length; ai++) {
                var asc = fa2[ai];
                var aid = String(call(asc, "identifier") || "");
                if (aid.indexOf(bundle) >= 0 && responds(asc, "layerManager")) { st.sceneHow = "FBSceneManager " + aid; return asc; }
              }
            }
          }
        }
      } catch (eFB2) {}

      if (responds(m, "externalApplicationSceneHandles")) {
        var hs = call(m, "externalApplicationSceneHandles");
        var harr = asList(hs);
        if (harr.length) {
          for (var j = 0; j < harr.length; j++) {
            var h = harr[j];
            var bid = "";
            try { var ap = call(h, "application"); if (ap) bid = String(call(ap, "bundleIdentifier") || ""); } catch (eB) {}
            var sid = "";
            try { sid = String(call(h, "sceneIdentifier") || ""); } catch (eS) {}
            if (bid === bundle || (sid && sid.indexOf(bundle) >= 0)) {
              var s2 = asScene(h);
              if (s2) { st.sceneHow = "externalApplicationSceneHandles " + bid + "/" + sid; return s2; }
            }
          }
        }
      }
    } catch (e) {}
    return null;
  }

  function sceneId(scene) {
    try { return scene ? String(call(scene, "identifier") || "") : ""; } catch (e) { return ""; }
  }

  // Ép scene foreground để app vẽ (giống MilkyWay): mutableCopy settings -> setForeground:YES ->
  // updateSettings:withTransitionContext:. Nếu không có thì thử 3 tham số.
  function setSceneForeground(scene, fg) {
    if (!scene) return false;
    try {
      var settings = call(scene, "settings");
      if (settings) {
        var mut = call(settings, "mutableCopy");
        if (mut && responds(mut, "setForeground:")) {
          call(mut, "setForeground:", !!fg);
          if (responds(scene, "updateSettings:withTransitionContext:")) {
            call(scene, "updateSettings:withTransitionContext:", mut, null);
            return true;
          }
          if (responds(scene, "updateSettings:withTransitionContext:completion:")) {
            call(scene, "updateSettings:withTransitionContext:completion:", mut, null, null);
            return true;
          }
        }
      }
    } catch (e) {}
    try {
      if (responds(scene, "updateSettings:")) { var m2 = call(scene, "mutableSettings"); if (m2) { call(m2, "setForeground:", !!fg); call(scene, "updateSettings:", m2); return true; } }
    } catch (e2) {}
    return false;
  }

  function appObject(bundle) {
    try {
      var AC = cls("SBApplicationController");
      if (!AC) return null;
      var si = call(AC, "sharedInstance");
      if (!si) return null;
      if (responds(si, "applicationWithBundleIdentifier:")) return call(si, "applicationWithBundleIdentifier:", bundle);
      if (responds(si, "applicationWithDisplayIdentifier:")) return call(si, "applicationWithDisplayIdentifier:", bundle);
    } catch (e) {}
    return null;
  }
  function appPid(bundle) {
    try {
      var a = appObject(bundle);
      if (!a) return 0;
      var ps = call(a, "processState");
      if (ps) {
        if (responds(ps, "pid")) { var p = call(ps, "pid"); if (p > 0) return p; }
        if (responds(ps, "processIdentifier")) { var q = call(ps, "processIdentifier"); if (q > 0) return q; }
      }
      if (responds(a, "pid")) { var r = call(a, "pid"); if (r > 0) return r; }
    } catch (e) {}
    return 0;
  }
  function appRunning(bundle) {
    try {
      var a = appObject(bundle);
      if (!a) return false;
      var ps = call(a, "processState");
      if (ps && responds(ps, "isRunning")) return !!ps.isRunning();
    } catch (e) {}
    return appPid(bundle) > 0;
  }

  // Giữ tiến trình app: RBSAssertion (reason BackgroundUI + cờ chống suspend). Một app vừa
  // được khởi động ở chế độ suspended có thể chưa có pid ngay, nên thử lại mỗi giây.
  function tryAcquireAssertion(bundle, rec) {
    if (rec.assertion) return true;
    try {
      var pid = appPid(bundle);
      if (pid <= 0 || pid === rec.deadPid) return false;
      rec.pid = pid;
      var T = cls("RBSTarget"), A = cls("RBSLegacyAttribute"), S = cls("RBSAssertion");
      if (!T || !A || !S) return false;
      if (!responds(T, "targetWithPid:") || !responds(A, "attributeWithReason:flags:")) return false;
      var target = T.targetWithPid_(pid);
      var attr = A.attributeWithReason_flags_(RBS_REASON_BACKGROUND_UI, RBS_FLAGS);
      if (!target || !attr) return false;
      var assertion = S.alloc().initWithExplanation_target_attributes_("ChatHeads floating window", target, [attr]);
      if (!assertion || !responds(assertion, "acquireWithError:")) return false;
      var ok = call(assertion, "acquireWithError:", null);
      if (ok) {
        rec.assertion = assertion;
        logOnce("rbs:" + bundle, "ChatHeads: keep-alive assertion for " + bundle + " pid " + pid);
        return true;
      }
      rec.deadPid = pid;      // đừng thử lại cùng pid mỗi giây (tránh log rác)
    } catch (e) {
      logOnce("rbsErr:" + bundle, "ChatHeads: RBS assertion failed for " + bundle + ": " + errText(e));
    }
    return false;
  }

  function acquireKeepAlive(bundle) {
    if (!bundle) return;
    var existing = st.keep[bundle];
    if (existing) {
      // Đã có: nếu tiến trình đổi (app bị kill rồi mở lại) thì nhả assertion cũ và làm lại.
      if (existing.pid > 0) {
        var now = appPid(bundle);
        if (now === existing.pid) return;
        if (now > 0) releaseKeepAlive(bundle, true);
      } else if (existing.assertion) {
        return;
      }
    }
    if (!st.keep[bundle]) {
      st.keep[bundle] = { assertion: null, timer: null, scene: null, pid: 0, deadPid: 0 };
    }
    var rec = st.keep[bundle];
    if (!rec.timer) {
      rec.timer = every(1.0, function () {
        try {
          if (!st.on || !st.keep[bundle]) return;
          if (!rec.assertion) tryAcquireAssertion(bundle, rec);
          var sc = sceneForBundle(bundle);
          if (sc) { rec.scene = sc; setSceneForeground(sc, true); }
        } catch (e2) {}
      });
    }
    tryAcquireAssertion(bundle, rec);
  }

  function releaseKeepAlive(bundle, keepScene) {
    var rec = st.keep[bundle];
    if (!rec) return;
    try { if (rec.timer) rec.timer(); } catch (e) {}
    try { if (rec.assertion && responds(rec.assertion, "invalidate")) rec.assertion.invalidate(); } catch (e2) {}
    if (!keepScene) {
      try { if (rec.scene) setSceneForeground(rec.scene, false); } catch (e3) {}
    }
    delete st.keep[bundle];
  }
  function releaseAllKeepAlive() {
    for (var k in st.keep) { try { releaseKeepAlive(k); } catch (e) {} }
    st.keep = {};
  }

  // ---------------- mở app, rung ----------------
  function openApp(b) {
    var app = sharedApp();
    try {
      if (responds(app, "launchApplicationWithIdentifier:suspended:")) {
        // App vừa được khởi động ở nền (suspended:YES) sẽ không lên foreground bằng cùng lệnh:
        // dùng suspended:NO để đưa nó ra màn hình.
        app.launchApplicationWithIdentifier_suspended_(b.def.bundle, false);
        log("ChatHeads: opened " + b.def.bundle + " full screen");
        return;
      }
    } catch (e) {}
    try {
      if (b.def.url) {
        var url = cls("NSURL").URLWithString_(b.def.url);
        if (url && responds(app, "openURL:options:completionHandler:")) {
          app.openURL_options_completionHandler_(url, {}, null);
        }
      }
    } catch (e2) {}
  }

  // Đưa SpringBoard về màn hình chính mà không cần block (script không truyền được block):
  // homeHardwareButton.buttonActions.performSinglePressUpActions — đúng chỗ SpringBoard tự gọi
  // khi nhận cú nhấn nút Home (xem -[SpringBoard _handleGotoHomeScreenShortcut:]).
  function goHome() {
    try {
      var sb = sharedApp();
      var hb = call(sb, "homeHardwareButton");
      var ba = hb ? call(hb, "buttonActions") : null;
      if (ba && responds(ba, "performSinglePressUpActions")) {
        ba.performSinglePressUpActions();
        return true;
      }
    } catch (e) {}
    try {
      var sb2 = sharedApp();
      if (responds(sb2, "_simulateHomeButtonPress")) { sb2._simulateHomeButtonPress(); return true; }
    } catch (e2) {}
    // Sau cùng: bảo trình chuyển app đóng về màn hình chính (MilkyWay dùng cách này sau khi dựng cửa sổ).
    try {
      var S = cls("SBMainSwitcherViewController"), L = cls("SBAppLayout");
      var sw = S ? call(S, "sharedInstance") : null;
      var home = L ? call(L, "homeScreenAppLayout") : null;
      if (sw && home && responds(sw, "_dismissSwitcherNoninteractivelyToAppLayout:dismissFloatingSwitcher:animated:")) {
        sw._dismissSwitcherNoninteractivelyToAppLayout_dismissFloatingSwitcher_animated_(home, true, true);
        return true;
      }
    } catch (e3) {}
    return false;
  }

  function haptic() {
    if (!pref("haptic")) return;
    try {
      var G = cls("UIImpactFeedbackGenerator");
      if (!G) return;
      if (!st.haptic) st.haptic = G.alloc().initWithStyle_(1);   // Medium
      st.haptic.impactOccurred();
    } catch (e) {}
  }

  // ================= cửa sổ nổi (chat head kiểu Android) =================
  // Ý tưởng: đưa scene của app vào một UIWindow nhỏ của SpringBoard. App vẫn vẽ ở kích
  // thước màn hình thật rồi ta thu nhỏ toàn bộ nội dung bằng transform, nên chữ và bố cục
  // của app y như thật (giống MilkyWay/SplitFloat). Cửa sổ con không phủ cả màn hình nên
  // chạm ra ngoài vẫn xuống app bên dưới; riêng bàn phím nằm ở cửa sổ riêng cấp cao và dùng
  // SBFTouchPassThroughWindow (chạm vào chính nó thì trả nil).

  function className(o) {
    try { return String(call(o, "class")); } catch (e) { return ""; }
  }
  function floatSceneFrame(scene) {
    try {
      var s = call(scene, "settings");
      var f = s ? call(s, "frame") : null;
      if (f && f[2] > 0 && f[3] > 0) return [f[2], f[3]];
    } catch (e) {}
    return [st.sw, st.sh];
  }

  function rawSceneOrientation(scene) {
    try {
      var s = call(scene, "settings");
      if (s && responds(s, "interfaceOrientation")) {
        var o = Number(call(s, "interfaceOrientation"));
        if (o >= 1 && o <= 4) return o;
      }
    } catch (e) {}
    return 0;
  }
  function interfaceSize() {
    return st.windowFollows ? [st.sw, st.sh] : [st.sh, st.sw];
  }
  function toInterfacePoint(x, y, follows, sw, sh, o) {
    if (follows) return [x, y];
    if (o === 2) return [sw - x, sh - y];
    if (o === 3) return [y, sw - x];
    if (o === 4) return [sh - y, x];
    return [x, y];
  }
  function toWindowPoint(x, y, follows, sw, sh, o) {
    if (follows) return [x, y];
    if (o === 2) return [sw - x, sh - y];
    if (o === 3) return [sw - y, x];
    if (o === 4) return [y, sh - x];
    return [x, y];
  }
  function windowToInterfacePoint(x, y) {
    return toInterfacePoint(x, y, st.windowFollows, st.sw, st.sh, st.orientation);
  }
  function interfaceToWindowPoint(x, y) {
    return toWindowPoint(x, y, st.windowFollows, st.sw, st.sh, st.orientation);
  }
  function bubbleTransform() {
    return st.windowFollows ? [1, 0, 0, 1, 0, 0] : transformFor(st.orientation);
  }
  function supportedOrientationMask(scene) {
    try {
      var cs = call(scene, "clientSettings");
      if (cs && responds(cs, "supportedInterfaceOrientations")) {
        return Number(call(cs, "supportedInterfaceOrientations")) || 0;
      }
    } catch (e) {}
    return 0;
  }
  function supportedOrientationFor(scene, o) {
    var mask = supportedOrientationMask(scene);
    if (mask) {
      if (mask & (1 << o)) return o;
      if (st.orientation >= 1 && st.orientation <= 4 && (mask & (1 << st.orientation))) return st.orientation;
      if (mask & (1 << 1)) return 1;
      if (mask & (1 << 2)) return 2;
      if (mask & (1 << 3)) return 3;
      if (mask & (1 << 4)) return 4;
    }
    return o;
  }
  function contentOrientationFor(scene) {
    var o = 0;
    // Ưu tiên settings.interfaceOrientation (hướng scene thật sự đang dùng); clientSettings có
    // thể còn là hướng cũ ngay sau khi xoay.
    try {
      var s = call(scene, "settings");
      if (s && responds(s, "interfaceOrientation")) o = Number(call(s, "interfaceOrientation"));
    } catch (e0) {}
    if (!(o >= 1 && o <= 4)) {
      try {
        var cs = call(scene, "clientSettings");
        if (cs && responds(cs, "interfaceOrientation")) o = Number(call(cs, "interfaceOrientation"));
      } catch (e1) {}
    }
    if (!(o >= 1 && o <= 4)) o = st.orientation;
    return supportedOrientationFor(scene, o);
  }
  // Báo cho scene của app trong cửa sổ nổi xoay theo hướng hiện tại (nếu app hỗ trợ). Scene
  // đang ở nền không tự nhận hướng mới như khi nó ở trước.
  function applySceneOrientation(scene, want) {
    if (!scene || !(want >= 1 && want <= 4)) return false;
    try {
      var s = call(scene, "settings");
      if (!s) return false;
      if (responds(s, "interfaceOrientation") && Number(call(s, "interfaceOrientation")) === want) return false;
      var client = call(scene, "clientSettings");
      if (client && responds(client, "supportedInterfaceOrientations")) {
        var mask = Number(call(client, "supportedInterfaceOrientations")) || 0;
        if (mask && !(mask & (1 << want))) return false;
      }
      var mut = null;
      try { mut = call(s, "mutableCopy"); } catch (e0) {}
      if (!mut || !responds(mut, "setInterfaceOrientation:")) return false;
      call(mut, "setInterfaceOrientation:", want);
      if (responds(scene, "updateSettings:withTransitionContext:")) call(scene, "updateSettings:withTransitionContext:", mut, null);
      else if (responds(scene, "updateSettings:withTransitionContext:completion:")) call(scene, "updateSettings:withTransitionContext:completion:", mut, null, null);
      else return false;
      return true;
    } catch (e) { return false; }
  }
  // SBSceneManager (không phải FBSceneManager): nơi có scene handle + newSceneViewController
  // và danh sách scene "đang ở trước" — cần cho bàn phím của app trong cửa sổ nổi.
  function sbSceneManager(scene) {
    var c = null;
    try { if (st.scene && responds(st.scene, "sceneManager")) c = call(st.scene, "sceneManager"); } catch (e0) {}
    if (c && responds(c, "existingSceneHandleForScene:")) return c;
    try {
      var d = call(scene, "delegate");
      if (d && responds(d, "existingSceneHandleForScene:")) return d;
    } catch (eD) {}
    try {
      var ws = cls("SBMainWorkspace");
      if (ws && responds(ws, "sharedInstance")) {
        var w = call(ws, "sharedInstance");
        if (w && responds(w, "sceneManager")) c = call(w, "sceneManager");
      }
    } catch (e1) {}
    if (c && responds(c, "existingSceneHandleForScene:")) return c;
    try {
      var CO = cls("SBSceneManagerCoordinator");
      if (CO && responds(CO, "mainDisplaySceneManager")) c = call(CO, "mainDisplaySceneManager");
    } catch (e2) {}
    if (c && responds(c, "existingSceneHandleForScene:")) return c;
    return null;
  }
  function isOurWindow(w) {
    try {
      var t = Number(call(w, "tag"));
      return t === FTAG || t === KB_TAG || (t >= WTAG && t <= WTAG + APPS.length);
    } catch (e) { return false; }
  }
  // SpringBoard giành bàn phím cho cửa sổ vừa bị chạm; cửa sổ của tweak không được giành mất
  // bàn phím của app đang host. MilkyWay dùng đúng hai hook này (PR #116 của nullptr).
  function installKeyboardHooks() {
    if (st.kbHooksDone) return;
    st.kbHooksDone = true;
    try {
      if (cls("SBKeyboardFocusCoordinator")) {
        hook("SBKeyboardFocusCoordinator", "shouldAllowInteractionTrackingKeyboardFocusUpdateForWindow:", function (self, orig, window) {
          try { if (isOurWindow(window)) return false; } catch (e0) {}
          return orig(window);
        });
      }
    } catch (e1) {}
    try {
      if (cls("SpringBoard")) {
        hook("SpringBoard", "_systemShellAllowsInteractionTrackingKeyboardFocusUpdateForWindow:", function (self, orig, window) {
          try { if (isOurWindow(window)) return false; } catch (e2) {}
          return orig(window);
        });
      }
    } catch (e3) {}
  }
  // Dùng đúng view của SpringBoard cho scene (scene handle -> newSceneViewController) thay cho
  // container layer thô: chỉ view thật mới đưa được bàn phím (InputUI) tới đúng chỗ.
  function makeSceneView(scene, ref) {
    try {
      if (pref("kbview") === false) { logOnce("kbOff", "ChatHeads: keyboard: scene view is off in settings"); return null; }
      var mgr = sbSceneManager(scene);
      if (!mgr) { logOnce("kbNoMgr", "ChatHeads: keyboard: no SBSceneManager"); return null; }
      logOnce("kbMgr", "ChatHeads: keyboard manager = " + className(mgr));
      if (!responds(mgr, "existingSceneHandleForScene:")) { logOnce("kbNoHandleSel", "ChatHeads: keyboard: scene manager has no existingSceneHandleForScene:"); return null; }
      var handle = call(mgr, "existingSceneHandleForScene:", scene);
      if (!handle) { logOnce("kbNoHandle", "ChatHeads: keyboard: no scene handle"); return null; }
      if (!responds(handle, "newSceneViewController")) { logOnce("kbNoVC", "ChatHeads: keyboard: handle has no newSceneViewController"); return null; }
      var vc = call(handle, "newSceneViewController");
      if (!vc) { logOnce("kbVCnil", "ChatHeads: keyboard: newSceneViewController returned nil"); return null; }
      try { call(vc, "setContentReferenceSize:withContentOrientation:andContainerOrientation:", [ref[0], ref[1]], 1, 1); } catch (e0) {}
      try { call(vc, "setSceneResizesHostedContext:", true); } catch (e1) {}
      var view = call(vc, "view");
      if (!view) { logOnce("kbNoView", "ChatHeads: keyboard: scene view controller has no view"); return null; }
      var inner = responds(vc, "_sceneView") ? call(vc, "_sceneView") : null;
      var vs = inner && inner !== view ? [view, inner] : [view];
      for (var i = 0; i < vs.length; i++) {
        var v = vs[i];
        try { v.setFrame_([0, 0, ref[0], ref[1]]); } catch (e2) {}
        try { if (responds(v, "setActive:")) call(v, "setActive:", true); } catch (e3) {}
        try { if (responds(v, "setVisible:")) call(v, "setVisible:", true); } catch (e4) {}
        try { if (responds(v, "setOcclusionState:inSteadyState:")) call(v, "setOcclusionState:inSteadyState:", 0, true); } catch (e5) {}
        try { if (responds(v, "_updateReferenceSize:andOrientation:")) call(v, "_updateReferenceSize:andOrientation:", [ref[0], ref[1]], 1); } catch (e6) {}
        try { if (responds(v, "setDisplayMode:animationFactory:completion:")) call(v, "setDisplayMode:animationFactory:completion:", 4, null, null); } catch (e7) {}
        try { if (responds(v, "_refresh")) call(v, "_refresh"); } catch (e8) {}
      }
      try { if (responds(vc, "setDisplayMode:animationFactory:completion:")) call(vc, "setDisplayMode:animationFactory:completion:", 4, null, null); } catch (e9) {}
      logOnce("kbView:" + (sceneId(scene) || "?"), "ChatHeads: keyboard: scene view ready for " + (sceneId(scene) || "?"));
      return { controller: vc, handle: handle, manager: mgr, view: view, inner: inner };
    } catch (e) {
      logOnce("kbSceneViewErr", "ChatHeads: keyboard: scene view failed: " + errText(e));
      return null;
    }
  }
  function setHas(set, obj) {
    try { return !!call(set, "containsObject:", obj); } catch (e) { return false; }
  }
  // Thêm/gỡ scene handle khỏi danh sách "đang ở trước" của SBSceneManager. Chỉ gỡ những gì
  // chính tweak đã thêm, để không lấy mất handle mà SpringBoard vẫn đang theo dõi.
  function addSceneHandle(manager, handle, add, f) {
    if (!manager || !handle) return;
    try {
      if (add) {
        if (f) { f.addedSets = []; f.reportedAdded = false; }
        var cn = className(manager);
        if (cn.indexOf("SceneManager") < 0 || cn.indexOf("FBSceneManager") >= 0) return;
        var fg = kvcValue(manager, "_externalForegroundApplicationSceneHandles");
        var fgHad = fg ? setHas(fg, handle) : false;
        var names = ["_externalApplicationSceneHandles", "_externalForegroundApplicationSceneHandles"];
        for (var i = 0; i < names.length; i++) {
          var set = kvcValue(manager, names[i]);
          if (!set) continue;
          if (!setHas(set, handle)) {
            try { call(set, "addObject:", handle); if (f) f.addedSets.push(set); } catch (e0) {}
          }
        }
        if (!fgHad && responds(manager, "_addReportedForegroundExternalApplicationSceneHandle:")) {
          call(manager, "_addReportedForegroundExternalApplicationSceneHandle:", handle);
          if (f) f.reportedAdded = true;
        }
      } else {
        if (f && f.addedSets) {
          for (var j = 0; j < f.addedSets.length; j++) {
            try { call(f.addedSets[j], "removeObject:", handle); } catch (e1) {}
          }
          f.addedSets = [];
        }
        if (f && f.reportedAdded && responds(manager, "_removeReportedForegroundExternalApplicationSceneHandle:")) {
          call(manager, "_removeReportedForegroundExternalApplicationSceneHandle:", handle);
          f.reportedAdded = false;
        }
      }
    } catch (e2) {}
  }
  function attachKeyboard(f, scene) {
    if (!f || !f.handle || !f.manager) return false;
    try {
      installKeyboardHooks();
      addSceneHandle(f.manager, f.handle, true, f);
      var ext = cls("_UISceneEventDeferringExtension"), host = cls("_UISceneEventDeferringHostComponent");
      if (ext && host) {
        try { if (!responds(scene, "conformsToExtension:") || !call(scene, "conformsToExtension:", ext)) call(scene, "addExtension:", ext); } catch (e0) {}
        var comp = null;
        try { if (responds(scene, "componentForExtension:ofClass:")) comp = call(scene, "componentForExtension:ofClass:", ext, host); } catch (e1) {}
        if (comp) {
          try {
            if (!f.keyboardPath) {
              var path = cls("UIViewController") ? call(cls("UIViewController").alloc(), "init") : null;
              if (path) { try { path.setView_(f.root); } catch (e2) {} f.keyboardPath = path; }
            }
            if (f.keyboardPath) call(comp, "setValue:forKey:", f.keyboardPath, "_firstResponderTrackingSelectionPath");
          } catch (e3) {}
          try { if (responds(comp, "sceneDidActivate:")) call(comp, "sceneDidActivate:", scene); } catch (e4) {}
          f.deferComponent = comp;
        }
      }
      f.keyboardAttached = true;
      return true;
    } catch (e) {
      logOnce("kbAttach:" + f.key, "ChatHeads: keyboard attach: " + errText(e));
      return false;
    }
  }
  function detachKeyboard(f) {
    if (!f) return;
    try { if (f.manager && f.handle) addSceneHandle(f.manager, f.handle, false, f); } catch (e0) {}
    try { if (f.sceneVC && responds(f.sceneVC, "invalidate")) call(f.sceneVC, "invalidate"); } catch (e1) {}
    f.handle = null; f.manager = null; f.sceneVC = null; f.keyboardAttached = false; f.deferComponent = null;
  }
  function keyboardVisible(scene) {
    try {
      var lm = scene ? call(scene, "layerManager") : null;
      var layers = lm ? asList(call(lm, "layers")) : [];
      for (var i = 0; i < layers.length; i++) {
        if (responds(layers[i], "isKeyboardLayer") && call(layers[i], "isKeyboardLayer")) return true;
      }
    } catch (e) {}
    try {
      var sc = st.scene;
      if (sc && responds(sc, "medusaHostedKeyboardWindowController")) {
        var c = call(sc, "medusaHostedKeyboardWindowController");
        if (c && responds(c, "isKeyboardVisibleForSpringBoard") && call(c, "isKeyboardVisibleForSpringBoard")) return true;
      }
    } catch (e2) {}
    return false;
  }
  function defaultKeyboardFrame(o) {
    try {
      var K = cls("UIKeyboard");
      if (K && responds(K, "defaultFrameForInterfaceOrientation:")) {
        var f = call(K, "defaultFrameForInterfaceOrientation:", o);
        if (f && f[2] > 0 && f[3] > 0) return f;
      }
    } catch (e) {}
    return null;
  }
  function portraitRectToInterface(f, o) {
    if (!f) return null;
    var x = f[0], y = f[1], w = f[2], h = f[3];
    if (o === 1) return [x, y, w, h];
    if (o === 2) return [st.sw - x - w, st.sh - y - h, w, h];
    if (o === 3) return [y, st.sw - x - w, h, w];
    if (o === 4) return [st.sh - y - h, x, h, w];
    return [x, y, w, h];
  }
  function keyboardRectInterface(scene) {
    try {
      var sc = st.scene;
      if (sc && responds(sc, "medusaHostedKeyboardWindowController")) {
        var c = call(sc, "medusaHostedKeyboardWindowController");
        if (c) {
          var w = responds(c, "medusaHostedKeyboardWindow") ? call(c, "medusaHostedKeyboardWindow") : null;
          if (w) {
            var vis = responds(c, "isKeyboardVisibleForSpringBoard") ? !!call(c, "isKeyboardVisibleForSpringBoard") : true;
            if (vis) {
              var f = call(w, "frame");
              if (f && f[2] > 0 && f[3] > 0) {
                var r = st.windowFollows ? f : portraitRectToInterface(f, st.orientation);
                if (r && r[3] < interfaceSize()[1]) return r;
              }
            }
          }
        }
      }
    } catch (e0) {}
    try {
      var wins = asList(views("UIWindow"));
      for (var i = 0; i < wins.length; i++) {
        var w2 = wins[i];
        var n = className(w2);
        if (n.indexOf("Keyboard") < 0) continue;
        var t = 0; try { t = Number(call(w2, "tag")); } catch (e1) {}
        if (t === FTAG || t === KB_TAG) continue;
        var f2 = call(w2, "frame");
        if (f2 && f2[2] > 0 && f2[3] > 0) {
          var r2 = st.windowFollows ? f2 : portraitRectToInterface(f2, st.orientation);
          if (r2 && r2[3] < interfaceSize()[1]) return r2;
        }
      }
    } catch (e2) {}
    var df = defaultKeyboardFrame(st.orientation);
    if (df && st.orientation >= 3 && df[2] < df[3]) df = portraitRectToInterface(df, st.orientation);
    return df;
  }
  // Cửa sổ đã được người dùng kéo góc (freeform): nội dung app phải dàn lại theo đúng khung
  // thay vì thu/phóng đều giữ tỉ lệ như trước. Áp dụng cho mọi cửa sổ app, trừ launcher.
  function freeformFloat(f) {
    return !!(f && !f.launcher && f.userSized);
  }
  // Hướng scene nên có cho cửa sổ kéo tự do: app xoay theo khung (ngang ↔ dọc) để dàn lại bố
  // cục như iPad, và ↻ xoay thêm 90° thì app cũng đổi hướng tương ứng để vẫn lấp đầy khung.
  function freeformWantOrientation(f) {
    var manualOdd = ((f.manualRotation || 0) % 180) !== 0;
    // Vùng đệm 6% quanh hình vuông để khỏi lật hướng app liên tục khi khung vừa chạm mép.
    var curLand = contentOrientationFor(f.scene) >= 3;
    // Lúc bàn phím thu nhỏ cửa sổ tạm thời: xét theo khung thật người dùng đã kéo.
    var kw = f.kbSaved ? f.kbSaved.w : f.w, kh = f.kbSaved ? f.kbSaved.h : f.h;
    var winLand;
    if (kw > kh * 1.06) winLand = true;
    else if (kh > kw * 1.06) winLand = false;
    else winLand = curLand !== manualOdd;
    var land = winLand !== manualOdd;
    if (land) return (st.orientation === 3 || st.orientation === 4) ? st.orientation : 3;
    return (st.orientation === 1 || st.orientation === 2) ? st.orientation : 1;
  }
  // Gửi hướng mong muốn cho scene trong cửa sổ kéo tự do. Scene đổi hướng bất đồng bộ nên
  // tick gọi lại thưa thớt; lúc đang kéo góc thì để yên, thả tay mới đổi (tránh giật qua lại).
  function syncFreeformOrientation(f, force) {
    if (!freeformFloat(f) || !f.scene) return false;
    var want = freeformWantOrientation(f);
    // Đang kéo góc thì chưa đổi hướng app (tránh đổi giữa lúc tay đang giữ); thả tay rồi đổi.
    if (!force && st.floatResize && st.floatResize.key === f.key) return false;
    // App không hỗ trợ hướng này: đừng gửi lại mỗi nhịp, cứ để khung tự khớp theo hướng app.
    if (supportedOrientationFor(f.scene, want) !== want) return false;
    if (contentOrientationFor(f.scene) === want) {
      f.freeWantOrient = want; f.freeOrientTries = 0;
      return false;
    }
    if (f.freeWantOrient !== want) {
      f.freeWantOrient = want; f.freeOrientTries = 0;
      f.lastApplyTick = st.ticks;
      return applySceneOrientation(f.scene, want);
    }
    if (!force && (st.ticks - (f.lastApplyTick || 0)) <= 8) return false;
    // App nhận hướng nhưng không đổi (từ chối) thì thôi sau vài lần, không gửi mãi.
    if (!force && (f.freeOrientTries || 0) >= 3) return false;
    f.lastApplyTick = st.ticks;
    f.freeOrientTries = (f.freeOrientTries || 0) + 1;
    return applySceneOrientation(f.scene, want);
  }
  // Đổi kích thước thật của scene (settings.frame) để app tự bố cục lại theo khung mới, giống
  // MilkyWay (updateContentViewFrame:). Không có setFrame: thì thôi, vẫn dùng cách cũ.
  function setSceneFrame(scene, w, h) {
    if (!scene || !(w > 0) || !(h > 0)) return false;
    try {
      var stg = call(scene, "settings");
      if (!stg) return false;
      var mut = null;
      try { mut = call(stg, "mutableCopy"); } catch (e0) {}
      if (!mut) { try { if (responds(scene, "mutableSettings")) mut = call(scene, "mutableSettings"); } catch (eM) {} }
      if (!mut || !responds(mut, "setFrame:")) return false;
      call(mut, "setFrame:", [0, 0, Math.round(w), Math.round(h)]);
      if (responds(scene, "updateSettings:withTransitionContext:")) {
        call(scene, "updateSettings:withTransitionContext:", mut, null);
        return true;
      }
      if (responds(scene, "updateSettings:withTransitionContext:completion:")) {
        call(scene, "updateSettings:withTransitionContext:completion:", mut, null, null);
        return true;
      }
    } catch (e) {}
    return false;
  }
  // Kích thước scene (toạ độ màn hình) ứng với khung nội dung bw x bh: app vẽ theo hướng giao
  // diện của nó, nên nếu hướng đó khác hướng màn hình thì khung scene bị đảo w/h.
  function sceneFrameForBuffer(bw, bh) {
    var bufLandscape = bw > bh, dispLandscape = st.sw > st.sh;
    return (bufLandscape === dispLandscape) ? [Math.round(bw), Math.round(bh)] : [Math.round(bh), Math.round(bw)];
  }
  // Báo cho scene view + scene về kích thước nội dung mới: app nhận frame mới và tự dàn lại bố
  // cục (không phải scale/letterbox như trước). Chỉ gửi khi kích thước/hướng đổi, hoặc khi hệ
  // thống đã từng nhận rồi mà bị trả về khung màn hình (tick phát hiện).
  function applyFreeformSceneSize(f, bw, bh) {
    if (!f) return;
    var w = Math.max(80, Math.round(bw)), h = Math.max(80, Math.round(bh));
    var sf = sceneFrameForBuffer(w, h);
    var sw = sf[0], sh = sf[1];
    var dimsChanged = (f.freeW !== w || f.freeH !== h);
    var sfChanged = (!f.freeScene || f.freeScene[0] !== sw || f.freeScene[1] !== sh);
    var real = f.scene ? floatSceneFrame(f.scene) : null;
    var drift = !!(f.freeSceneOk && real && (real[0] !== sw || real[1] !== sh));
    // Đang kéo góc: gửi frame sang app thưa thớt (~60ms) để đỡ nặng; thả tay sẽ gửi đúng
    // kích thước cuối. (Khung hiển thị vẫn đi theo tay ngay lập tức.)
    var dragging = !!(st.floatResize && f.key && st.floatResize.key === f.key);
    if (dragging && !drift && !sfChanged) {
      var nowT = Date.now();
      if (f.freeSentAt && (nowT - f.freeSentAt) < 60) {
        try { if (f.usingSceneView && f.inner) f.inner.setFrame_([0, 0, w, h]); } catch (eT0) {}
        try {
          for (var hi = 0; hi < f.hosts.length; hi++) f.hosts[hi].setFrame_([0, 0, w, h]);
        } catch (eT1) {}
        return;
      }
      f.freeSentAt = nowT;
    }
    if (drift) {
      f.freeDriftTries = (f.freeDriftTries || 0) + 1;
      f.freeDriftAt = st.ticks;
      if (f.freeDriftTries > 5) {
        f.freeSceneOk = false;
        logOnce("sfd:" + f.key, "ChatHeads: scene keeps its own frame for " +
                (f.def && f.def.name ? f.def.name : "app") + " - stop forcing");
        return;
      }
    }
    if (dimsChanged || sfChanged || drift) {
      if (dimsChanged || sfChanged) f.freeDriftTries = 0;
      f.freeW = w; f.freeH = h; f.freeScene = [sw, sh];
      if (f.sceneVC) {
        try { call(f.sceneVC, "setContentReferenceSize:withContentOrientation:andContainerOrientation:", [sw, sh], 1, 1); } catch (e0) {}
        try {
          if (f.inner && responds(f.inner, "_updateReferenceSize:andOrientation:"))
            call(f.inner, "_updateReferenceSize:andOrientation:", [sw, sh], 1);
        } catch (e1) {}
      }
      if (f.scene) {
        var okSf = false;
        try { okSf = setSceneFrame(f.scene, sw, sh); } catch (e2) {}
        f.freeSceneOk = okSf;
        if (!okSf) logOnce("sf:" + f.key, "ChatHeads: scene frame not supported for " +
                           (f.def && f.def.name ? f.def.name : "app") + " (no setFrame:/updateSettings)");
      }
    }
    try { if (f.usingSceneView && f.inner) f.inner.setFrame_([0, 0, w, h]); } catch (e3) {}
    try {
      for (var i = 0; i < f.hosts.length; i++) f.hosts[i].setFrame_([0, 0, w, h]);
    } catch (e4) {}
  }
  function layoutFloatContent(f) {
    if (!f || f.launcher || !f.container) return;
    var co = contentOrientationFor(f.scene);
    var bs = contentBaseSize(f);
    var baseW = bs[0], baseH = bs[1];
    var autoAngle = 0;
    if (co >= 3) {
      if (st.orientation >= 3 && co !== st.orientation) autoAngle = Math.PI;
    } else if (co === 2) autoAngle = Math.PI;
    var angle = autoAngle + ((f.manualRotation || 0) % 360) * Math.PI / 180;
    var c = Math.cos(angle), s = Math.sin(angle);
    var free = freeformFloat(f);
    var boxW = Math.abs(c) > 0.5 ? baseW : baseH;
    var boxH = Math.abs(c) > 0.5 ? baseH : baseW;
    var scale = Math.min(f.w / boxW, f.h / boxH);
    try {
      var cl = f.container.layer();
      cl.setCornerRadius_(free ? 24 : 24 / (scale || 1));
      if (responds(cl, "setMaskedCorners:")) cl.setMaskedCorners_(15);
      cl.setMasksToBounds_(true);
    } catch (eC) {}
    try {
      if (free) {
        // Kéo tự do: nội dung app dàn lại theo khung, không scale đều giữ tỉ lệ như bản cũ.
        // - Khung cùng hướng với app: app nhận đúng kích thước khung (tỉ lệ 1:1) và tự bố cục lại.
        // - Khung ngược hướng (vd game ngang trong khung dọc, app không đổi hướng được): app vẫn
        //   nhận khung theo tỉ lệ gốc của nó, nằm giữa (có viền) chứ không bị bóp méo.
        co = contentOrientationFor(f.scene);
        autoAngle = 0;
        if (co >= 3) {
          if (st.orientation >= 3 && co !== st.orientation) autoAngle = Math.PI;
        } else if (co === 2) autoAngle = Math.PI;
        angle = autoAngle + ((f.manualRotation || 0) % 360) * Math.PI / 180;
        c = Math.cos(angle); s = Math.sin(angle);
        var oddT = Math.abs(c) < 0.5;
        var wl = f.w > f.h, col = co >= 3;
        var bw, bh;
        if (((wl ? 1 : 0) ^ (oddT ? 1 : 0)) === (col ? 1 : 0)) {
          bw = oddT ? f.h : f.w;
          bh = oddT ? f.w : f.h;
        } else {
          // Khung không cùng hướng app và app không đổi hướng được: giữ tỉ lệ gốc của app.
          var iszN = interfaceSize();
          var nat = ((col ? 1 : 0) === (iszN[0] > iszN[1] ? 1 : 0)) ? iszN : [iszN[1], iszN[0]];
          var sc2 = oddT ? Math.min(f.w / nat[1], f.h / nat[0])
                         : Math.min(f.w / nat[0], f.h / nat[1]);
          bw = nat[0] * sc2; bh = nat[1] * sc2;
        }
        bw = Math.max(80, Math.round(bw)); bh = Math.max(80, Math.round(bh));
        f.container.setTransform_([1, 0, 0, 1, 0, 0]);
        f.container.setFrame_([0, 0, bw, bh]);
        f.container.setTransform_([c, s, -s, c, 0, 0]);
        f.container.setCenter_([f.w / 2, f.h / 2]);
        applyFreeformSceneSize(f, bw, bh);
        return;
      }
      f.container.setTransform_([1, 0, 0, 1, 0, 0]);
      f.container.setFrame_([0, 0, baseW, baseH]);
      f.container.setTransform_([c * scale, s * scale, -s * scale, c * scale, 0, 0]);
      f.container.setCenter_([f.w / 2, f.h / 2]);
      if (f.usingSceneView && f.inner) { try { f.inner.setFrame_([0, 0, baseW, baseH]); } catch (e1) {} }
    } catch (e2) {}
  }
  function contentBaseSize(f) {
    var co = contentOrientationFor(f.scene);
    var ref = f.ref;
    var contentLandscape = co >= 3, refLandscape = ref[0] > ref[1];
    if (contentLandscape === refLandscape) return [ref[0], ref[1]];
    return [ref[1], ref[0]];
  }
  function contentAspectFor(f) {
    var bs = contentBaseSize(f);
    var auto = 0;
    if (f.contentOrientation >= 3) {
      if (st.orientation >= 3 && f.contentOrientation !== st.orientation) auto = Math.PI;
    } else if (f.contentOrientation === 2) auto = Math.PI;
    var total = auto + ((f.manualRotation || 0) % 360) * Math.PI / 180;
    var odd = Math.abs(Math.cos(total)) < 0.5;
    return odd ? bs[1] / bs[0] : bs[0] / bs[1];
  }
  // Đặt lại kích thước cửa sổ theo đúng tỉ lệ nội dung app (giữ diện tích cũ) để không còn khoảng
  // trắng thừa trên/dưới hoặc trái/phải.
  function fitFloatToContent(f) {
    if (!f || f.launcher || !f.scene) return;
    if (freeformFloat(f)) return;
    var aspect = contentAspectFor(f);
    if (!(aspect > 0)) return;
    var isz = interfaceSize();
    var maxW = Math.max(120, isz[0] - 16);
    var maxH = Math.max(80, isz[1] - 16 - TITLE_H);
    var oldW = f.w, oldH = f.h;
    var area = oldW * oldH;
    var nw = Math.sqrt(area * aspect), nh = nw / aspect;
    if (nw > maxW) { nw = maxW; nh = nw / aspect; }
    if (nh > maxH) { nh = maxH; nw = nh * aspect; }
    var minW = 140, minH = 100;
    if (nw < minW) { nw = Math.min(minW, maxW); nh = nw / aspect; }
    if (nh < minH) { nh = Math.min(minH, maxH); nw = nh * aspect; }
    if (nw > maxW) { nw = maxW; nh = nw / aspect; }
    if (nh > maxH) { nh = maxH; nw = nh * aspect; }
    var cx = f.ix + oldW / 2, cy = f.iy + oldH / 2;
    f.w = Math.max(80, Math.round(nw));
    f.h = Math.max(80, Math.round(nh));
    f.ix = cx - f.w / 2;
    f.iy = cy - f.h / 2;
    layoutFloat(f);
    clampFloat(f, true);
  }
  function rotateFloatContent(f) {
    if (!f || f.launcher) return;
    f.manualRotation = ((f.manualRotation || 0) + 90) % 360;
    if (freeformFloat(f)) {
      // Đổi hướng app tương ứng để vẫn lấp đầy khung, rồi xoay nội dung thêm 90° như cũ.
      syncFreeformOrientation(f, true);
      layoutFloat(f);
    } else fitFloatToContent(f);
    log("ChatHeads: rotate " + (f.def && f.def.name ? f.def.name : "") + " " + f.manualRotation);
  }
  function contentAngleFor(o) {
    // Giống MWWindowView: nội dung app xoay -90 cho landscapeLeft (3), +90 cho landscapeRight (4).
    return o === 2 ? Math.PI : o === 3 ? -Math.PI / 2 : o === 4 ? Math.PI / 2 : 0;
  }
  function contentTransformFor(o) {
    if (!(o >= 2 && o <= 4)) return [1, 0, 0, 1, 0, 0];
    var a = contentAngleFor(o), c = Math.cos(a), s = Math.sin(a);
    return [c, s, -s, c, 0, 0];
  }
  function contentToWindowPoint(x, y, o) {
    if (o === 2) return [st.sw - x, st.sh - y];
    if (o === 3) return [y, st.sh - x];
    if (o === 4) return [st.sw - y, x];
    return [x, y];
  }
  function panelIsRotated(f) {
    var co = (f && f.contentOrientation) || st.orientation;
    // Chỉ xoay root khi scene cửa sổ bị xoay so với thiết bị. Nếu thiết bị cũng dọc mà app
    // tự ép nội dung ngang, root/header vẫn đứng yên và chỉ nội dung app được bù góc.
    return (co >= 3) && !st.winLandscape && !st.windowFollows;
  }
  function screenDeltaToPanel(f, dx, dy) {
    if (!panelIsRotated(f)) return [dx, dy];
    var o = st.orientation;
    if (o === 2) return [-dx, -dy];
    if (o === 3) return [dy, -dx];
    if (o === 4) return [-dy, dx];
    return [dx, dy];
  }
  // Toạ độ chạm tuyệt đối trong hệ toạ độ màn hình, không phụ thuộc cửa sổ đang di chuyển.
  function gestureScreenPoint(f, g) {
    try {
      var loc = call(g, "locationInView:", f.win);
      if (!loc) return null;
      if (responds(f.win, "convertPoint:toWindow:")) {
        var p = call(f.win, "convertPoint:toWindow:", [loc[0], loc[1]], null);
        if (p) return [p[0], p[1]];
      }
      var wf = f.win.frame();
      if (wf) return [wf[0] + loc[0], wf[1] + loc[1]];
    } catch (e) {}
    return null;
  }
  function panelSpaceSize(f) {
    return panelIsRotated(f) ? interfaceSize() : [st.sw, st.sh];
  }
  function floatWindowFrame(f) {
    var W = f.w, H = f.h + TITLE_H;
    if (!panelIsRotated(f)) return [f.ix, f.iy, W, H];
    var p1 = toWindowPoint(f.ix, f.iy, false, st.sw, st.sh, st.orientation);
    var p2 = toWindowPoint(f.ix + W, f.iy + H, false, st.sw, st.sh, st.orientation);
    return [Math.min(p1[0], p2[0]), Math.min(p1[1], p2[1]),
            Math.abs(p2[0] - p1[0]), Math.abs(p2[1] - p1[1])];
  }
  // Đặt vị trí cửa sổ theo tâm thật trên màn hình, kể cả khi panel đang bị xoay.
  function setFloatScreenCenter(f, wcx, wcy) {
    var W = f.w, H = f.h + TITLE_H;
    var cx = wcx, cy = wcy;
    if (panelIsRotated(f)) {
      var o = st.orientation;
      if (o === 2) { cx = st.sw - wcx; cy = st.sh - wcy; }
      else if (o === 3) { cx = wcy; cy = st.sw - wcx; }
      else if (o === 4) { cx = st.sh - wcy; cy = wcx; }
    }
    f.ix = cx - W / 2;
    f.iy = cy - H / 2;
  }
  function layoutFloat(f) {
    if (!f) return;
    var W = f.w, H = f.h + TITLE_H;
    var winW = W, winH = H, rot = [1, 0, 0, 1, 0, 0];
    if (panelIsRotated(f)) {
      winW = H; winH = W;
      rot = transformFor(st.orientation);
    }
    f.winW = winW; f.winH = winH;
    try {
      f.root.setTransform_([1, 0, 0, 1, 0, 0]);
      f.root.setFrame_([0, 0, W, H]);
      f.root.setTransform_(rot);
      f.root.setCenter_([winW / 2, winH / 2]);
      if (f.panel) f.panel.setFrame_([0, 0, W, H]);
      if (f.launcher && f.searchWrap) {
        f.searchWrap.setFrame_([12, TITLE_H + 8, Math.max(0, W - 24), 40]);
        if (f.search) f.search.setFrame_([38, 0, Math.max(0, W - 24 - 48), 40]);
        if (f.searchIcon) f.searchIcon.setFrame_([12, 10, 20, 20]);
        f.holder.setFrame_([0, TITLE_H + (f.searchH || 0), W, Math.max(0, f.h - (f.searchH || 0))]);
        if (f.noResult) f.noResult.setFrame_([12, TITLE_H + (f.searchH || 0) + 40, Math.max(0, W - 24), 40]);
      } else {
        f.holder.setFrame_([0, TITLE_H, W, f.h]);
      }
      f.head.setFrame_([0, 0, W, TITLE_H]);
      if (f.halo) f.halo.setFrame_([0, TITLE_H - 1, W, 1]);
      var iszT = Math.round(TITLE_H * 0.52);
      var tx = 12 + iszT + 8;
      var rightButtons = f.rotate ? 2 * TITLE_H : TITLE_H;
      f.title.setFrame_([tx, 0, Math.max(0, W - tx - rightButtons), TITLE_H]);
      f.close.setFrame_([W - TITLE_H, 0, TITLE_H, TITLE_H]);
      if (f.rotate) f.rotate.setFrame_([W - 2 * TITLE_H, 0, TITLE_H, TITLE_H]);
      if (f.resize) f.resize.setFrame_([W - 38, H - 38, 30, 30]);
    } catch (e0) {}
    layoutFloatContent(f);
    if (f.launcher) layoutLauncherGrid(f);
    if (f.launcher && f.langPop) layoutLanguagePopup(f);
    if (f.placeholder) { try { f.placeholder.setFrame_([0, 0, f.w, f.h]); } catch (e1) {} }
    placeFloat(f);
  }
  function updateKeyboardLayout(f) {
    if (!f || !f.scene) return;
    var vis = keyboardVisible(f.scene);
    var kb = null;
    var isz0 = interfaceSize();
    if (vis) {
      kb = keyboardRectInterface(f.scene);
      if (!kb) kb = defaultKeyboardFrame(st.orientation);
      if (kb && (kb[3] <= 0 || kb[3] >= isz0[1] - 20)) kb = null;
      if (!kb) {      // ước lượng cuối cùng để cửa sổ vẫn né bàn phím
        var kh = st.orientation >= 3 ? 200 : 336;
        kb = [0, isz0[1] - kh, isz0[0], kh];
      }
    }
    var state = (vis && kb) ? "up" : "down";
    if (state !== f.kbState) {
      f.kbState = state;
      log("ChatHeads: keyboard " + state + (kb ? " frame=" + kb.join(",") : "") + " float=" + f.w + "x" + f.h);
    }
    var oldW = f.w, oldH = f.h, oldIx = f.ix, oldIy = f.iy;
    if (vis && kb) {
      if (!f.kbSaved) f.kbSaved = { w: f.w, h: f.h, ix: f.ix, iy: f.iy, userSized: !!f.userSized };
      var isz = interfaceSize();
      var top = kb[1];
      if (top <= 0) top = isz[1] - kb[3];      // khung chỉ có kích thước, không có gốc
      var maxH = Math.max(140, top - marginTop() - 8 - TITLE_H);
      if (f.h > maxH) {
        var ratio = maxH / f.h;
        f.h = Math.round(maxH);
        if (!f.userSized) f.w = Math.max(MIN_FLOAT_W, Math.round(f.w * ratio));
        else f.w = Math.min(f.w, isz[0] - 16);
      }
      var H = f.h + TITLE_H;
      if (f.iy + H > top - 4) f.iy = top - 4 - H;
      if (f.iy < 8) f.iy = 8;
      f.w = Math.min(f.w, isz[0] - 16);
    } else if (f.kbSaved) {
      if (!f.userSized || freeformFloat(f)) { f.w = f.kbSaved.w; f.h = f.kbSaved.h; }
      f.ix = f.kbSaved.ix; f.iy = f.kbSaved.iy;
      f.kbSaved = null;
    }
    if (f.w !== oldW || f.h !== oldH || f.ix !== oldIx || f.iy !== oldIy) {
      layoutFloat(f);
      clampFloat(f);
    }
  }

  // Hàm giữ app sống (assertion) có áp cho scene id này không.
  function keepForSceneId(id) {
    if (!id) return false;
    var s = String(id);
    for (var k in st.keep) if (s.indexOf(k) >= 0) return true;
    for (var k2 in st.launching) if (s.indexOf(k2) >= 0) return true;
    return false;
  }

  // Tạo container host scene. iOS 26 dùng initWithScene:debugDescription:, đời cũ hơn
  // initWithScene:.
  function makeHostContainer(scene) {
    var C = cls("_UISceneLayerHostContainerView");
    if (!C || !scene) return null;
    var c = null;
    try {
      if (responds(C, "instancesRespondToSelector:") && call(C, "instancesRespondToSelector:", "initWithScene:debugDescription:")) {
        c = call(C.alloc(), "initWithScene:debugDescription:", scene, "ChatHeads");
      }
    } catch (e) {}
    if (!c) { try { c = call(C.alloc(), "initWithScene:", scene); } catch (e2) {} }
    return c || null;
  }

  function clearKbHosts() {
    for (var i = 0; i < st.kbHosts.length; i++) {
      try { st.kbHosts[i].removeFromSuperview(); } catch (e) {}
    }
    st.kbHosts = [];
  }

  // Dựng lại các host view của scene: mỗi layer một host view. Layer ngoài (bàn phím) cho vào
  // cửa sổ bàn phím riêng.
  function populateHost(f, scene) {
    var c = f.container;
    if (!c || !scene) return 0;
    var lm = call(scene, "layerManager");
    var layers = lm ? asList(call(lm, "layers")) : [];
    var count = 0;
    if (!layers.length) return 0;
    for (var i = 0; i < layers.length; i++) {
      var hv = null;
      try { hv = call(c, "_createHostViewForLayer:", layers[i]); } catch (e) { hv = null; }
      if (!hv) continue;
      count++;
      var name = className(hv);
      if (name.indexOf("ExternalSceneLayerHostView") >= 0) {
        // bàn phím / camera / alert: cửa sổ riêng, cấp cao
        ensureKbWindow();
        if (st.kbWin) {
          try { hv.setFrame_([0, 0, st.sw, st.sh]); } catch (e2) {}
          try { st.kbWin.addSubview_(hv); } catch (e3) {}
          st.kbHosts.push(hv);
        }
      } else {
        try {
          hv.setFrame_([0, 0, f.ref[0], f.ref[1]]);
          c.addSubview_(hv);
        } catch (e4) {}
        f.hosts.push(hv);
      }
    }
    return count;
  }

  function ensureKbWindow() {
    if (st.kbWin) return st.kbWin;
    if (!st.scene) return null;
    var C = cls("SBFTouchPassThroughWindow") || cls("UIWindow");
    if (!C) return null;
    var win = null;
    try { win = call(C.alloc(), "initWithWindowScene:", st.scene); } catch (e) {}
    if (!win) { try { win = call(C.alloc(), "initWithFrame:", [0, 0, st.sw, st.sh]); } catch (e2) {} }
    if (!win) return null;
    try {
      win.setWindowLevel_(KB_LEVEL);
      win.setBackgroundColor_(clearColor());
      win.setTag_(KB_TAG);
      win.setHidden_(true);
      win.setFrame_([0, 0, st.sw, st.sh]);
    } catch (e3) {}
    whenGone(win, "setHidden:", 1);
    st.kbWin = win;
    return win;
  }

  // Frame cửa sổ nổi theo phần trăm bề ngang màn hình và giới hạn chiều cao.
  function floatSizeFor(ref, o) {
    var isz = interfaceSize();
    var availW = isz[0];
    var availH = isz[1];
    var pct = clamp(Math.round(numberValue(pref("floatSize"), 82)), 55, 100);
    var w = Math.round(availW * pct / 100);
    var contentLandscape = (o || st.orientation) >= 3;
    var refLandscape = ref[0] > ref[1];
    var nW = (contentLandscape === refLandscape) ? ref[0] : ref[1];
    var nH = (contentLandscape === refLandscape) ? ref[1] : ref[0];
    var aspect = nH / nW;
    var h = Math.round(w * aspect);
    var maxH = Math.round(availH * 0.72);
    if (h > maxH) { h = maxH; w = Math.round(h / aspect); }
    return [w, h];
  }

  function buildFloatWindow(b, scene) {
    var win = st.floatWin;
    if (!win) {
      var C = cls("UIWindow");
      if (!C) return null;
      try { win = call(C.alloc(), "initWithWindowScene:", st.scene); } catch (e) { win = null; }
      if (!win) { try { win = call(C.alloc(), "initWithFrame:", [0, 0, 100, 100]); } catch (e2) { win = null; } }
      if (!win) return null;
      try {
        win.setWindowLevel_(FLOAT_LEVEL);
        win.setBackgroundColor_(clearColor());
        win.setTag_(FTAG);
        win.setHidden_(true);
      } catch (e3) {}
      whenGone(win, "setHidden:", 1);
      st.floatWin = win;
    }
    try { win.setTag_(FTAG); win.setWindowLevel_(FLOAT_LEVEL); } catch (eR) {}
    var ref = floatSceneFrame(scene);
    var origO = rawSceneOrientation(scene);
    try { applySceneOrientation(scene, st.orientation); } catch (eO) {}
    var co = contentOrientationFor(scene);
    var sz = st.floatSizes[b.key] ? st.floatSizes[b.key].slice() : floatSizeFor(ref, co);
    var isz2 = interfaceSize();
    var w = Math.min(sz[0], Math.max(MIN_FLOAT_W, isz2[0] - 16));
    var h = Math.min(sz[1], Math.max(MIN_FLOAT_H, isz2[1] - 16 - TITLE_H));

    // Thẻ giống chat head Messenger: nền trắng, bo tròn cả 4 góc, bóng đổ mềm; đầu thẻ có icon app +
    // tên app, nút ✕ tròn bên phải. Nội dung app nằm dưới, bo theo góc thẻ.
    // root là lớp bóng (không cắt), panel là lớp nội dung bo góc và cắt subview.
    var root = call(cls("UIView").alloc(), "initWithFrame:", [0, 0, w, h + TITLE_H]);
    root.setBackgroundColor_(clearColor());
    root.setClipsToBounds_(false);
    root.setUserInteractionEnabled_(true);
    var rl = root.layer();
    rl.setCornerRadius_(24);
    rl.setShadowColor_(rgb(0, 0, 0, 1).CGColor());
    rl.setShadowOpacity_(0.38);
    rl.setShadowRadius_(22);
    rl.setShadowOffset_([0, 10]);
    rl.setMasksToBounds_(false);
    var panel = call(cls("UIView").alloc(), "initWithFrame:", [0, 0, w, h + TITLE_H]);
    panel.setBackgroundColor_(rgb(1, 1, 1, 1));
    panel.setClipsToBounds_(true);
    panel.setUserInteractionEnabled_(true);
    var pl = panel.layer();
    pl.setCornerRadius_(24);
    pl.setMasksToBounds_(true);
    root.addSubview_(panel);

    // Thanh đầu thẻ: kéo để di chuyển cửa sổ nổi.
    var head = call(cls("UIView").alloc(), "initWithFrame:", [0, 0, w, TITLE_H]);
    head.setBackgroundColor_(rgb(1, 1, 1, 1));
    head.setUserInteractionEnabled_(true);
    var halo = call(cls("UIView").alloc(), "initWithFrame:", [0, TITLE_H - 1, w, 1]);
    halo.setBackgroundColor_(rgb(0.90, 0.91, 0.94, 1));
    halo.setUserInteractionEnabled_(false);
    head.addSubview_(halo);

    // Icon app nhỏ trong đầu thẻ
    var ic = iconImage(b.def.bundle);
    var isz = Math.round(TITLE_H * 0.52);
    var iconV = cls("UIImageView").alloc().initWithFrame_([12, Math.round((TITLE_H - isz) / 2), isz, isz]);
    iconV.setClipsToBounds_(true);
    iconV.layer().setCornerRadius_(isz / 2);
    if (ic) { iconV.setImage_(ic); iconV.setContentMode_(2); }
    head.addSubview_(iconV);

    var title = call(cls("UILabel").alloc(), "initWithFrame:", [12 + isz + 8, 0, w - 12 - isz - 8 - 2 * TITLE_H, TITLE_H]);
    title.setText_(b.def.name);
    title.setTextColor_(rgb(0.08, 0.09, 0.12, 1));
    try { title.setFont_(cls("UIFont").boldSystemFontOfSize_(15)); } catch (e4) {}
    head.addSubview_(title);

    // Nút ✕ tròn
    var close = call(cls("UIView").alloc(), "initWithFrame:", [w - TITLE_H, 0, TITLE_H, TITLE_H]);
    close.setBackgroundColor_(clearColor());
    close.setUserInteractionEnabled_(true);
    var xdot = call(cls("UIView").alloc(), "initWithFrame:", [Math.round((TITLE_H - 26) / 2), Math.round((TITLE_H - 26) / 2), 26, 26]);
    xdot.setBackgroundColor_(rgb(0.93, 0.94, 0.96, 1));
    xdot.layer().setCornerRadius_(13);
    xdot.setUserInteractionEnabled_(false);
    var xlab = call(cls("UILabel").alloc(), "initWithFrame:", [0, 0, 26, 26]);
    xlab.setText_("✕");
    xlab.setTextAlignment_(1);
    xlab.setTextColor_(rgb(0.35, 0.37, 0.42, 1));
    try { xlab.setFont_(cls("UIFont").boldSystemFontOfSize_(12)); } catch (e5) {}
    xdot.addSubview_(xlab);
    close.addSubview_(xdot);
    head.addSubview_(close);

    // Nút xoay nội dung 90° (kế bên nút ✕)
    var rotate = call(cls("UIView").alloc(), "initWithFrame:", [w - 2 * TITLE_H, 0, TITLE_H, TITLE_H]);
    rotate.setBackgroundColor_(clearColor());
    rotate.setUserInteractionEnabled_(true);
    var rdot = call(cls("UIView").alloc(), "initWithFrame:", [Math.round((TITLE_H - 26) / 2), Math.round((TITLE_H - 26) / 2), 26, 26]);
    rdot.setBackgroundColor_(rgb(0.93, 0.94, 0.96, 1));
    rdot.layer().setCornerRadius_(13);
    rdot.setUserInteractionEnabled_(false);
    var rlab = call(cls("UILabel").alloc(), "initWithFrame:", [0, 0, 26, 26]);
    rlab.setText_("↻");
    rlab.setTextAlignment_(1);
    rlab.setTextColor_(rgb(0.35, 0.37, 0.42, 1));
    try { rlab.setFont_(cls("UIFont").boldSystemFontOfSize_(15)); } catch (eR5) {}
    rdot.addSubview_(rlab);
    rotate.addSubview_(rdot);
    head.addSubview_(rotate);
    panel.addSubview_(head);

    // Khung chứa nội dung app
    var holder = call(cls("UIView").alloc(), "initWithFrame:", [0, TITLE_H, w, h]);
    holder.setClipsToBounds_(true);
    holder.setBackgroundColor_(rgb(0.95, 0.96, 0.98, 1));
    try {
      var hl = holder.layer();
      hl.setCornerRadius_(24);
      if (responds(hl, "setMaskedCorners:")) hl.setMaskedCorners_(15);
      hl.setMasksToBounds_(true);
    } catch (eH) {}
    panel.addSubview_(holder);

    // Tay nắm kéo to/nhỏ ở góc dưới-phải của thẻ.
    var resize = call(cls("UIView").alloc(), "initWithFrame:", [w - 38, h + TITLE_H - 38, 30, 30]);
    resize.setBackgroundColor_(clearColor());
    resize.setUserInteractionEnabled_(true);
    var rlbl = call(cls("UILabel").alloc(), "initWithFrame:", [2, 2, 26, 26]);
    rlbl.setText_("◢");
    rlbl.setTextAlignment_(2);
    rlbl.setTextColor_(rgb(0.55, 0.57, 0.62, 1));
    try { rlbl.setFont_(cls("UIFont").systemFontOfSize_(15)); } catch (eR2) {}
    resize.addSubview_(rlbl);
    panel.addSubview_(resize);

    win.addSubview_(root);
    // hiện ra bằng hiệu ứng phóng to nhẹ + mờ dần
    anim(root, "transform.scale", 0.82, 1, 0.26, "easeOut");
    anim(root, "opacity", 0, 1, 0.18, "easeOut");

    var f = {
      key: b.key, def: b.def, win: win, root: root, panel: panel, holder: holder, head: head, halo: halo,
      title: title, close: close, rotate: rotate, manualRotation: 0, scene: scene, ref: ref, container: null, hosts: [],
      w: w, h: h, ix: Math.round((isz2[0] - w) / 2),
      iy: Math.round(Math.max(marginTop(), (isz2[1] - h - TITLE_H) / 2)),
      placeholder: null, gestures: {}, resize: resize, usingSceneView: false,
      sceneVC: null, handle: null, manager: null, inner: null, keyboardPath: null,
      keyboardAttached: false, deferComponent: null, kbSaved: null, kbState: "",
      userSized: !!st.floatSizes[b.key], winW: w, winH: h + TITLE_H,
      contentOrientation: contentOrientationFor(scene), lastOrientation: st.orientation,
      origSceneRef: ref.slice(), origSceneOrient: origO, freeW: 0, freeH: 0
    };

    // Ưu tiên view thật của SpringBoard cho scene (có bàn phím); nếu không được thì lùi về
    // container layer thô như cũ.
    var sv = makeSceneView(scene, ref);
    if (sv) {
      f.sceneVC = sv.controller; f.handle = sv.handle; f.manager = sv.manager;
      f.container = sv.view; f.inner = sv.inner; f.usingSceneView = true;
      try { holder.addSubview_(sv.view); } catch (eS) {}
    } else {
      var c = makeHostContainer(scene);
      if (c) {
        f.container = c;
        try { holder.addSubview_(c); } catch (e6) {}
      }
    }

    attachFloatGestures(f);
    st.float = f;
    if (freeformFloat(f)) syncFreeformOrientation(f, true);
    else applySceneOrientation(scene, st.orientation);
    f.lastOrientation = st.orientation;
    f.lastApplyTick = st.ticks;
    layoutFloat(f);
    if (!f.userSized) fitFloatToContent(f);
    return f;
  }

  function placeFloat(f) {
    try { f.win.setFrame_(floatWindowFrame(f)); } catch (e) {}
  }

  function clampFloat(f, loose) {
    var isz = panelSpaceSize(f);
    var W = f.w, H = f.h + TITLE_H;
    if (loose) {
      // Cho phép kéo cửa sổ ra sát mép, chỉ giữ lại một phần đầu thẻ để không mất hút.
      var keep = 64;
      f.ix = clamp(f.ix, keep - W, isz[0] - keep);
      f.iy = clamp(f.iy, keep - H, isz[1] - keep);
    } else {
      f.ix = clamp(f.ix, 8, Math.max(8, isz[0] - W - 8));
      f.iy = clamp(f.iy, 8, Math.max(8, isz[1] - H - 8));
    }
    layoutFloat(f);
  }

  function attachFloatGestures(f) {
    var win = f.win;
    st.floatAttaching = true;
    try {
      var pan = cls("UIPanGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
      if (pan) { f.gestures.pan = pan; f.head.addGestureRecognizer_(pan); }
      var tap = cls("UITapGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
      if (tap) { f.gestures.close = tap; f.close.addGestureRecognizer_(tap); }
      if (f.rotate) {
        var rtap = cls("UITapGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
        if (rtap) { f.gestures.rotate = rtap; f.rotate.addGestureRecognizer_(rtap); }
      }
      if (f.resize) {
        var rpan = cls("UIPanGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
        if (rpan) { f.gestures.resize = rpan; f.resize.addGestureRecognizer_(rpan); }
      }
    } catch (e) {}
    st.floatAttaching = false;
  }

  function floatPanEvent(f, g) {
    var state = 0;
    try { state = Number(g.state()); } catch (e) {}
    try {
      var sp = gestureScreenPoint(f, g);
      if (!sp) return;
      var ax = sp[0], ay = sp[1];
      if (state === 1) {
        st.floatDrag = { key: f.key, ix: f.ix, iy: f.iy, sx: ax, sy: ay };
      } else if (state === 2) {
        var d = st.floatDrag;
        if (!d || d.key !== f.key) return;
        var sd = screenDeltaToPanel(f, ax - d.sx, ay - d.sy);
        f.ix = d.ix + sd[0];
        f.iy = d.iy + sd[1];
        clampFloat(f, true);
        if (f.kbSaved) { f.kbSaved.ix = f.ix; f.kbSaved.iy = f.iy; }
      } else if (state === 3 || state === 4) {
        var d2 = st.floatDrag;
        if (!d2 || d2.key !== f.key) return;
        st.floatDrag = null;
        clampFloat(f, true);
        if (state === 3) haptic();
      }
    } catch (e2) {}
  }

  function floatResizeEvent(f, g) {
    var state = 0;
    try { state = Number(g.state()); } catch (e) {}
    try {
      var sp = gestureScreenPoint(f, g);
      if (!sp) return;
      var ax = sp[0], ay = sp[1];
      if (state === 1) {
        st.floatResize = { key: f.key, w: f.w, h: f.h, sx: ax, sy: ay };
      } else if (state === 2) {
        var d = st.floatResize;
        if (!d || d.key !== f.key) return;
        var sd = screenDeltaToPanel(f, ax - d.sx, ay - d.sy);
        var dx = sd[0], dy = sd[1];
        var isz = interfaceSize();
        var maxW = Math.max(120, isz[0] - 16);
        var maxH = Math.max(80, isz[1] - 16 - TITLE_H);
        // Kéo tự do: rộng/cao đổi độc lập, app bên trong dàn lại theo khung mới (như iPad
        // split view) chứ không ép giữ tỉ lệ nội dung như bản cũ.
        var nw = clamp(d.w + dx, 140, maxW);
        var nh = clamp(d.h + dy, 100, maxH);
        f.w = Math.max(80, Math.round(nw)); f.h = Math.max(80, Math.round(nh));
        f.userSized = true;
        f.kbSaved = null;
        layoutFloat(f);
        clampFloat(f);
      } else if (state === 3 || state === 4) {
        st.floatResize = null;
        f.userSized = true;
        if (state === 3) haptic();
        if (!f.launcher) {
          st.floatSizes[f.key] = [f.w, f.h];
          if (freeformFloat(f)) {
            syncFreeformOrientation(f, true);
            layoutFloat(f);
            log("ChatHeads: freeform " + (f.def && f.def.name ? f.def.name : "") +
                " window=" + f.w + "x" + f.h + " content=" + (f.freeW || f.w) + "x" + (f.freeH || f.h) +
                " scene=" + (f.freeScene ? f.freeScene[0] + "x" + f.freeScene[1] : "?") +
                " orientation=" + contentOrientationFor(f.scene));
          }
        }
      }
    } catch (e2) {}
  }

  // Kéo nội dung trong cửa sổ nổi không bị recognizer của ta cướp: chỉ recognizer của tiêu đề
  // và nút đóng mới được xử lý, các lời gọi khác đi tiếp bản gốc.
  function floatGesture(f, g) {
    try {
      if (!f || !g) return false;
      if (f.gestures.pan && g.isEqual_(f.gestures.pan)) { floatPanEvent(f, g); return true; }
      if (f.gestures.resize && g.isEqual_(f.gestures.resize)) { floatResizeEvent(f, g); return true; }
      if (f.launcher && f.langBtns) {
        for (var lbi = 0; lbi < f.langBtns.length; lbi++) {
          var lb = f.langBtns[lbi];
          if (lb.g && g.isEqual_(lb.g)) {
            var sLB = 0; try { sLB = Number(g.state()); } catch (eLB) {}
            if (sLB === 3) {
              var chosen = lb.lang, ff = f;
              after(0.02, function () {
                try { chooseLanguage(ff, chosen); } catch (eLB2) {}
              });
            }
            return true;
          }
        }
      }
      if (f.launcher && f.longs) {
        for (var li = 0; li < f.longs.length; li++) {
          var lp = f.longs[li];
          if (lp.g && g.isEqual_(lp.g)) {
            var sLP = 0; try { sLP = Number(g.state()); } catch (eLP) {}
            if (sLP === 1) {
              f.longAt = Date.now();
              try { haptic(); } catch (eH) {}
              toggleFavorite(lp.bundle);
              after(0.05, function () {
                try { if (st.launcher) { closeLauncher(); openLauncher(); } } catch (eL2) {}
              });
            }
            return true;
          }
        }
      }
      if (f.launcher && f.taps) {
        if (f.longAt && Date.now() - f.longAt < 700) return true;
        for (var ti = 0; ti < f.taps.length; ti++) {
          var tp = f.taps[ti];
          if (tp.g && g.isEqual_(tp.g)) {
            var sTap = 0; try { sTap = Number(g.state()); } catch (eT) {}
            if (sTap === 3) {
              var bundle = tp.bundle, name = tp.name;
              after(0.02, function () {
                try { closeLauncher(); openAppFloat(bundle, name); } catch (e4) {}
              });
            }
            return true;
          }
        }
      }
      if (f.gestures.rotate && g.isEqual_(f.gestures.rotate)) {
        var sRot = 0; try { sRot = Number(g.state()); } catch (eR) {}
        if (sRot === 3) {
          after(0.02, function () {
            try { if (st.float === f) rotateFloatContent(f); } catch (eR2) {}
          });
        }
        return true;
      }
      if (f.gestures.close && g.isEqual_(f.gestures.close)) {
        var s = 0; try { s = Number(g.state()); } catch (e) {}
        if (s === 3) {
          after(0.02, function () {
            try { if (f.launcher) closeLauncher(); else closeFloat(true); } catch (e2) {}
          });
        }
        return true;
      }
      if (f.phTap && g.isEqual_(f.phTap)) {
        var s2 = 0; try { s2 = Number(g.state()); } catch (e3) {}
        if (s2 === 3) {
          after(0.02, function () {
            try { var fb2 = st.float && st.float.key === f.key ? st.float : null; closeFloat(true); if (fb2) openApp(fb2); } catch (e4) {}
          });
        }
        return true;
      }
    } catch (e3) {}
    return false;
  }

  function layerSignature(scene) {
    try {
      var lm = call(scene, "layerManager");
      var layers = lm ? asList(call(lm, "layers")) : [];
      if (!layers.length) return "0";
      var parts = [];
      for (var i = 0; i < layers.length; i++) {
        var l = layers[i];
        var ctx = 0, name = "";
        try { ctx = Number(call(l, "contextID") || 0); } catch (e) {}
        try { name = String(call(l, "description") || ""); } catch (e2) {}
        parts.push(ctx + ":" + name.length);
      }
      return layers.length + "/" + parts.join(",");
    } catch (e3) { return "?"; }
  }

  // Dựng lại host view theo layer hiện tại. ignoreSig: bỏ qua so sánh (lần đầu). Trả về true
  // nếu có dựng lại.
  function refreshFloatLayers(ignoreSig) {
    var f = st.float;
    if (!f || !f.container || !f.scene) return false;
    if (f.usingSceneView) {
      // View thật của SpringBoard tự quản lý layer; chỉ cần biết khi nào có layer để bỏ
      // lớp phủ "đang mở…".
      var sv = layerSignature(f.scene);
      if (ignoreSig || sv !== "?" && sv !== f.layerSig) {
        f.layerSig = sv;
        updateFloatPlaceholder();
      }
      return false;
    }
    var sig = layerSignature(f.scene);
    if (!ignoreSig && sig !== "?" && sig === f.layerSig) {
      // không đổi: chỉ cập nhật ẩn/hiện cửa sổ bàn phím
      try { if (st.kbWin) st.kbWin.setHidden_(!st.kbHosts.length || !!st.locked); } catch (e0) {}
      return false;
    }
    f.layerSig = sig;
    // Bỏ các host view cũ (giữ container), rồi tạo lại theo layer hiện tại.
    for (var i = 0; i < f.hosts.length; i++) { try { f.hosts[i].removeFromSuperview(); } catch (e) {} }
    f.hosts = [];
    clearKbHosts();
    populateHost(f, f.scene);
    try { if (st.kbWin) st.kbWin.setHidden_(!st.kbHosts.length || !!st.locked); } catch (e3) {}
    if ((f.hosts.length + st.kbHosts.length) > 0) updateFloatPlaceholder();
    return true;
  }

  // Số layer app đang vẽ. App vừa bị khởi động ở nền (suspended) có 0 layer cho tới khi nó
  // thực sự được chạy — MilkyWay đánh thức bằng SIGCONT, script không gọi C được, nên ta đưa
  // app ra trước một nhịp để nó vẽ, rồi trả về màn hình chính và giữ scene bằng hook + assertion.
  function layersOf(scene) {
    try {
      var lm = scene ? call(scene, "layerManager") : null;
      return lm ? asList(call(lm, "layers")).length : 0;
    } catch (e) { return 0; }
  }
  function floatHasContent(f) {
    if (!f) return false;
    if (f.usingSceneView) return layersOf(f.scene) > 0;
    return (f.hosts.length + st.kbHosts.length) > 0;
  }

  // Mở cửa sổ nổi cho app. Nếu app đã chạy và có layer: dựng ngay. Nếu chưa (chưa chạy, hoặc
  // chạy ở nền nên 0 layer): đánh thức bằng cách mở app ra một nhịp rồi về màn hình chính.
  function openFloat(b) {
    if (!b) return;
    var bundle = b.def.bundle;
    if (!st.diagDone) { st.diagDone = true; log("ChatHeads: DIAG " + sceneDiag(bundle)); }
    st.floatTries = 0;
    st.floatFallback = false;
    var scene = sceneForBundle(bundle);
    var layers = scene ? layersOf(scene) : 0;
    log("ChatHeads: scene for " + bundle + " = " + (scene ? (sceneId(scene) || "yes") : "none") +
        " (mgr=" + (sceneManager() ? className(sceneManager()) : "none") + ", pid=" + appPid(bundle) +
        ", how=" + (scene ? st.sceneHow : "none") + ", appObj=" + (appObject(bundle) ? "yes" : "no") +
        ", layers=" + layers + ")");
    if (scene && layers > 0) { showFloat(b, scene); return; }
    startWake(b);
  }

  // Đánh thức app: đưa ra foreground để nó chạy thật (vẽ layer), chờ có scene + layer, giữ
  // scene lại (assertion + hook), bấm về màn hình chính, rồi mới dựng cửa sổ nổi.
  // Chỉ một lần cho mỗi app; các lần sau thấy st.launching[bundle] thì thôi.
  // jinsb 2.4+ ("resident" engine) cho script gọi C trong SpringBoard qua __jinsb.tools.C. Dùng
  // kill(pid, SIGCONT) để đánh thức app đang bị treo trong nền mà KHÔNG cần đưa app ra trước
  // (MilkyWay cũng làm vậy). Bản jinsb cũ không có thì trả false và tweak tự lùi về cách cũ.
  // Trả về 0 nếu kill() thành công, số khác nếu lỗi, null nếu không gọi được C.
  function sendCont(pid) {
    if (!(pid > 0)) return null;
    try {
      var t = null;
      try { if (typeof __jinsb !== "undefined" && __jinsb && __jinsb.tools) t = __jinsb.tools; } catch (e0) {}
      if (!t || typeof t.C !== "function") return null;
      var r = t.C("kill", BigInt(pid), 18n);      // kill(pid, SIGCONT); C(name, ...args)
      if (typeof r === "bigint") return r === 0n ? 0 : Number(r);
      return Number(r) || 0;
    } catch (e) { return null; }
  }

  function startWake(b) {
    var bundle = b.def.bundle;
    if (st.launching[bundle]) return;
    var rec = st.launching[bundle] = { key: b.key, def: b.def, tries: 0, phase: "bg", scene: null, layers: 0, cont: false };
    try {
      var app = sharedApp();
      if (responds(app, "launchApplicationWithIdentifier:suspended:")) {
        // Khởi động ở nền: app chạy mà không chiếm màn hình.
        app.launchApplicationWithIdentifier_suspended_(bundle, true);
        log("ChatHeads: starting " + bundle + " in the background");
      }
    } catch (e) { log("ChatHeads: wake " + bundle + " failed: " + errText(e)); }
    // Assertion sớm: giữ app không bị treo trong lúc chờ nó vẽ.
    acquireKeepAlive(bundle);
    var poll = every(0.25, guard("poll", function () {
      try {
        if (!st.on || !st.launching[bundle]) { poll(); return; }
        rec.tries++;
        var sc = sceneForBundle(bundle);
        if (sc) rec.scene = sc;
        rec.layers = sc ? layersOf(sc) : 0;
        if (rec.layers > 0) {
          if (rec.phase === "front") { wakeGoHome(bundle); return; }
          // App tự vẽ được trong nền: dựng cửa sổ nổi luôn, không cần đưa app ra trước.
          pollDone(bundle);
          log("ChatHeads: " + bundle + " is drawing in the background after " + rec.tries + " tries (layers=" + rec.layers + ")");
          showFloat({ key: rec.key, def: rec.def }, rec.scene);
          return;
        }
        if (rec.phase === "bg") {
          // Đánh thức app bị treo bằng SIGCONT (nếu jinsb hỗ trợ gọi C).
          // Gửi SIGCONT vài lần (mỗi ~1 s) cho tới khi app vẽ: lần đầu có thể rơi vào lúc app
          // chưa bị treo, lần sau mới đánh thức đúng lúc.
          if (rec.tries >= 2 && (rec.tries % 4) === 2) {
            var pid = appPid(bundle);
            if (pid > 0) {
              var r = sendCont(pid);
              if (r !== null) {
                rec.cont = true;
                logOnce("cont:" + bundle + ":" + pid + ":" + rec.tries,
                        "ChatHeads: " + bundle + " still has 0 layers - SIGCONT " + (r === 0 ? "sent to " + pid : "failed (" + r + ") for " + pid));
              } else if (!rec.contTried) {
                rec.contTried = true;
                log("ChatHeads: " + bundle + " still has 0 layers - SIGCONT is not available on this jinsb");
              }
            }
          }
          if (rec.tries >= 16) {             // ~4 s: không vẽ được trong nền, đưa app ra trước
            rec.phase = "front"; rec.tries = 0;
            log("ChatHeads: " + bundle + " did not draw in the background - bringing it to the front");
            try {
              var app2 = sharedApp();
              if (responds(app2, "launchApplicationWithIdentifier:suspended:")) app2.launchApplicationWithIdentifier_suspended_(bundle, false);
            } catch (e1) {}
          }
          return;
        }
        // phase "front": app đang ở trước; chờ nó vẽ.
        if (rec.tries >= 60) {               // ~15 s: bỏ, không tự mở app toàn màn hình
          pollDone(bundle);
          releaseKeepAlive(bundle);
          logOnce("noWake:" + bundle, "ChatHeads: no layers for " + bundle + " even after waking (probe: " + (st.sceneProbe || "?") + ")");
        }
      } catch (e2) { log("ChatHeads: poll " + bundle + ": " + errText(e2)); }
    }));
    rec.poll = poll;
  }

  // App vừa ra trước và đã vẽ: dựng cửa sổ nổi trước (như MilkyWay), giữ scene, rồi bấm về
  // màn hình chính. Nếu dựng trước rồi mới về Home, scene đã có host nên layer không bị tháo
  // giữa chuyển cảnh; hook foreground + assertion giữ nó tiếp tục vẽ trên màn hình chính.
  function wakeGoHome(bundle) {
    var rec = st.launching[bundle];
    if (!rec) return;
    acquireKeepAlive(bundle);
    if (rec.scene) setSceneForeground(rec.scene, true);
    if (rec.scene && rec.def) showFloat({ key: rec.key, def: rec.def }, rec.scene);
    var home = goHome();
    log("ChatHeads: " + bundle + " woke, going home=" + home);
    pollDone(bundle);
  }
  function pollDone(bundle) {
    var rec = st.launching[bundle];
    if (rec && rec.poll) { try { rec.poll(); } catch (e) {} }
    delete st.launching[bundle];
  }

  // Lớp phủ tạm khi cửa sổ nổi chưa có layer nào (app chưa kịp vẽ): nền sáng + tên app +
  // "đang mở…", thay vì một ô đen trơn. Tự biến mất khi layer đầu tiên được gắn.
  function updateFloatPlaceholder(failText) {
    var f = st.float;
    if (!f || !f.holder) return;
    var hasLayer = floatHasContent(f);
    try {
      if (hasLayer) {
        if (f.spinner) { try { if (responds(f.spinner, "stopAnimating")) f.spinner.stopAnimating(); } catch (e0) {} f.spinner = null; }
        if (f.placeholder) { f.placeholder.removeFromSuperview(); f.placeholder = null; f.phSub = null; f.phTap = null; }
        return;
      }
      if (f.placeholder) {
        if (failText && f.phSub) {
          try { f.phSub.setText_(failText); f.phSub.setTextColor_(rgb(0.85, 0.87, 0.92, 1)); } catch (eT) {}
          if (f.spinner) { try { if (responds(f.spinner, "stopAnimating")) f.spinner.stopAnimating(); } catch (eT2) {} }
        }
        return;
      }
      var ph = call(cls("UIView").alloc(), "initWithFrame:", [0, 0, f.w, f.h]);
      ph.setBackgroundColor_(rgb(0.11, 0.12, 0.15, 1));
      ph.setUserInteractionEnabled_(true);
      var title = call(cls("UILabel").alloc(), "initWithFrame:", [0, Math.max(10, Math.round(f.h * 0.42) - 14), f.w, 26]);
      title.setText_(b_name(f));
      title.setTextAlignment_(1);
      title.setTextColor_(rgb(0.85, 0.87, 0.92, 1));
      try { title.setFont_(cls("UIFont").boldSystemFontOfSize_(16)); } catch (e1) {}
      ph.addSubview_(title);
      var sub = call(cls("UILabel").alloc(), "initWithFrame:", [0, Math.max(10, Math.round(f.h * 0.42) + 14), f.w, 22]);
      sub.setText_(tr("opening"));
      sub.setTextAlignment_(1);
      sub.setTextColor_(rgb(0.55, 0.58, 0.65, 1));
      try { sub.setFont_(cls("UIFont").boldSystemFontOfSize_(12)); } catch (e2) {}
      ph.addSubview_(sub);
      f.phSub = sub;
      // Chạm vào lớp phủ khi app không hiện được: mở app toàn màn hình (người dùng chủ động).
      st.floatAttaching = true;
      try {
        var pht = cls("UITapGestureRecognizer").alloc().initWithTarget_action_(f.win, GESTURE_ACTION);
        if (pht) { f.phTap = pht; ph.addGestureRecognizer_(pht); }
      } catch (eG) {}
      st.floatAttaching = false;
      try {
        var AI = cls("UIActivityIndicatorView");
        if (AI && responds(AI, "alloc")) {
          var sp = call(AI.alloc(), "initWithActivityIndicatorStyle:", 2);   // WhiteLarge
          if (sp) {
            sp.setFrame_([Math.round(f.w / 2) - 16, Math.max(10, Math.round(f.h * 0.42) - 52), 32, 32]);
            if (responds(sp, "startAnimating")) sp.startAnimating();
            ph.addSubview_(sp);
            f.spinner = sp;
          }
        }
      } catch (eS) {}
      f.holder.addSubview_(ph);
      f.placeholder = ph;
    } catch (e3) {}
  }
  function b_name(f) { return (f && f.def && f.def.name) ? f.def.name : ""; }

  function showFloat(b, scene) {
    if (!st.on || !b || !scene) { log("ChatHeads: showFloat skipped (on=" + st.on + " bubble=" + !!b + " scene=" + !!scene + ")"); return; }
    log("ChatHeads: showFloat " + b.def.name + " scene " + (sceneId(scene) || "?"));
    st.floatBundle = b.def.bundle;
    if (st.launcher) { try { closeLauncher(); } catch (eCL) {} }
    // Đóng cửa sổ cũ (nếu khác app) và nhả assertion của app cũ.
    if (st.float && st.float.key !== b.key) closeFloat(true);
    try { setSceneForeground(scene, true); } catch (eF) {}
    var f = st.float && st.float.key === b.key ? st.float : null;
    if (!f) {
      f = buildFloatWindow(b, scene);
      if (!f) { log("ChatHeads: could not build the floating window - opening " + b.def.name + " full screen"); openApp(b); return; }
      log("ChatHeads: floating window built for " + b.def.name + " host=" + (f.container ? "yes" : "no") +
          " view=" + (f.usingSceneView ? "sceneVC" : "container") +
          " size=" + f.w + "x" + f.h + " content=" + f.contentOrientation +
          " mask=" + supportedOrientationMask(f.scene) + " layers=" + layersOf(f.scene));
    } else {
      // Dùng lại: cập nhật scene + kích thước (giữ kích thước người dùng đã kéo).
      f.scene = scene;
      f.ref = freeformFloat(f) ? interfaceSize() : floatSceneFrame(scene);
      if (!f.userSized) {
        var sz = floatSizeFor(f.ref, contentOrientationFor(scene));
        f.w = sz[0]; f.h = sz[1];
      }
      if (freeformFloat(f)) { f.freeScene = null; f.freeW = 0; f.freeH = 0; f.freeSceneOk = false; syncFreeformOrientation(f, true); }
      layoutFloat(f);
    }
    st.float = f;
    st.floatSinceTick = st.ticks;
    st.floatFallback = false;
    acquireKeepAlive(b.def.bundle);
    setSceneForeground(scene, true);
    var drew = refreshFloatLayers(true);
    log("ChatHeads: float layers " + layersOf(f.scene) + " in scene, hostViews=" +
        (f.hosts.length + st.kbHosts.length) + " view=" + (f.usingSceneView ? "sceneVC" : "container") + ", drew=" + drew);
    st.floatWait = { key: f.key, since: st.ticks };
    updateFloatPlaceholder();
    // Layer của app có thể xuất hiện muộn hơn cảnh báo foreground: dựng lại sau ít lâu.
    try {
      after(0.4, function () {
        try {
          if (st.on && st.float === f) {
            if (!f.keyboardAttached) attachKeyboard(f, scene);
            st.floatDirty = true;
            refreshFloatLayers(false);
          }
        } catch (eL) {}
      });
    } catch (eL2) {}
    clampFloat(f);
    try { f.win.setHidden_(!!st.locked); } catch (e6) {}
    if (!f.keyboardAttached) attachKeyboard(f, scene);
    applyLook();
    log("ChatHeads: floating window for " + b.def.name + " placed at " + f.ix + "," + f.iy + " level=" + FLOAT_LEVEL);
  }

  // Đóng cửa sổ nổi. keepApp=false: chỉ ẩn, giữ app chạy (dùng khi tắt tweak); mặc định
  // nhả assertion + sleep scene.
  function closeFloat(releaseApp) {
    var f = st.float;
    if (!f) return;
    st.float = null;
    st.floatBundle = null;
    st.floatDrag = null;
    st.floatResize = null;
    st.floatWait = null;
    detachKeyboard(f);
    // Trả scene về khung + hướng ban đầu để app không bị kẹt kích thước nhỏ sau khi đóng.
    if (f.userSized && f.scene) {
      if (f.origSceneOrient >= 1 && f.origSceneOrient <= 4) {
        try { applySceneOrientation(f.scene, f.origSceneOrient); } catch (eOrigO) {}
      }
      if (f.origSceneRef) {
        try { setSceneFrame(f.scene, f.origSceneRef[0], f.origSceneRef[1]); } catch (eOrig) {}
      }
    }
    try { if (f.placeholder) f.placeholder.removeFromSuperview(); } catch (eP) {}
    f.placeholder = null; f.phSub = null; f.phTap = null; f.spinner = null;
    try { f.win.setHidden_(true); } catch (e) {}
    try { if (f.root) f.root.removeFromSuperview(); } catch (eR) {}
    try {
      for (var i = 0; i < f.hosts.length; i++) { try { f.hosts[i].removeFromSuperview(); } catch (e0) {} }
      f.hosts = [];
      var c = f.container;
      if (c) { try { if (responds(c, "invalidate")) c.invalidate(); } catch (e2) {} }
    } catch (e3) {}
    clearKbHosts();
    try { if (st.kbWin) st.kbWin.setHidden_(true); } catch (e4) {}
    if (f.container) { try { f.container.removeFromSuperview(); } catch (e5) {} f.container = null; }
    if (releaseApp !== false) {
      try { releaseKeepAlive(f.def.bundle); } catch (e6) {}
      try { if (f.scene) setSceneForeground(f.scene, false); } catch (e7) {}
    }
    if (st.bubbles[f.key]) applyLook();
  }

  function closeAllFloats() {
    for (var k in st.launching) { try { releaseKeepAlive(k); } catch (e) {} }
    st.launching = {};
    closeFloat(true);
  }

  // ================= cửa sổ chọn ứng dụng (launcher) =================
  // Danh sách app lấy từ SBApplicationController (allInstalledApplications / allApplications).
  function installedApps() {
    var out = [], seen = {};
    function add(bundle, name, app) {
      if (!bundle || seen[bundle]) return;
      if (app) {
        if (responds(app, "isUninstalled") && call(app, "isUninstalled")) return;
        if (responds(app, "hasHiddenTag") && call(app, "hasHiddenTag")) return;
      }
      if (!name) name = bundle;
      seen[bundle] = true;
      out.push({ bundle: bundle, name: name });
    }
    try {
      var C = cls("SBApplicationController");
      var ctrl = C ? call(C, "sharedInstance") : null;
      if (!ctrl && C && responds(C, "sharedInstanceIfExists")) ctrl = call(C, "sharedInstanceIfExists");
      var list = null;
      if (ctrl) {
        if (responds(ctrl, "allInstalledApplications")) list = call(ctrl, "allInstalledApplications");
        if (!list && responds(ctrl, "allApplications")) list = call(ctrl, "allApplications");
      }
      var arr = asList(list);
      for (var i = 0; i < arr.length; i++) {
        var a = arr[i];
        var bundle = "", name = "";
        try { bundle = String(call(a, "bundleIdentifier") || ""); } catch (e0) {}
        try { name = String(call(a, "displayName") || ""); } catch (e1) {}
        add(bundle, name, a);
      }
    } catch (e) {}
    if (!out.length) {
      try {
        var W = cls("LSApplicationWorkspace");
        var ws = W ? call(W, "defaultWorkspace") : null;
        var list2 = ws ? call(ws, "allInstalledApplications") : null;
        var arr2 = asList(list2);
        for (var j = 0; j < arr2.length; j++) {
          var p = arr2[j];
          var b2 = "", n2 = "";
          try { b2 = String(call(p, "bundleIdentifier") || ""); } catch (e2) {}
          try { n2 = String(call(p, "localizedName") || call(p, "displayName") || ""); } catch (e3) {}
          add(b2, n2, p);
        }
      } catch (e4) {}
    }
    out.sort(function (a, c) { return a.name.localeCompare(c.name); });
    return out;
  }

  function launcherSize() {
    var isz = interfaceSize();
    var w = Math.min(380, Math.round(isz[0] * 0.86));
    var h = Math.min(560, Math.round(isz[1] * 0.72));
    return [Math.max(260, w), Math.max(260, h)];
  }

  function buildLauncherPanel(win, apps) {
    var sz = launcherSize();
    var w = sz[0], h = sz[1];
    var root = call(cls("UIView").alloc(), "initWithFrame:", [0, 0, w, h + TITLE_H]);
    root.setBackgroundColor_(clearColor());
    root.setClipsToBounds_(false);
    root.setUserInteractionEnabled_(true);
    var rl = root.layer();
    rl.setCornerRadius_(24);
    rl.setShadowColor_(rgb(0, 0, 0, 1).CGColor());
    rl.setShadowOpacity_(0.38);
    rl.setShadowRadius_(22);
    rl.setShadowOffset_([0, 10]);
    rl.setMasksToBounds_(false);
    var panel = call(cls("UIView").alloc(), "initWithFrame:", [0, 0, w, h + TITLE_H]);
    panel.setBackgroundColor_(rgb(1, 1, 1, 1));
    panel.setClipsToBounds_(true);
    panel.setUserInteractionEnabled_(true);
    var pl = panel.layer();
    pl.setCornerRadius_(24);
    pl.setMasksToBounds_(true);
    root.addSubview_(panel);

    var head = call(cls("UIView").alloc(), "initWithFrame:", [0, 0, w, TITLE_H]);
    head.setBackgroundColor_(rgb(1, 1, 1, 1));
    head.setUserInteractionEnabled_(true);
    var halo = call(cls("UIView").alloc(), "initWithFrame:", [0, TITLE_H - 1, w, 1]);
    halo.setBackgroundColor_(rgb(0.90, 0.91, 0.94, 1));
    halo.setUserInteractionEnabled_(false);
    head.addSubview_(halo);

    var iszT = Math.round(TITLE_H * 0.52);
    var iconV = cls("UIImageView").alloc().initWithFrame_([12, Math.round((TITLE_H - iszT) / 2), iszT, iszT]);
    var logo = logoImage();
    if (logo) { iconV.setImage_(logo); iconV.setContentMode_(1); }
    else {
      var sym = symbolImage("square.grid.2x2.fill");
      if (sym) { iconV.setImage_(sym); iconV.setContentMode_(1); iconV.setTintColor_(rgb(0.50, 0.34, 0.88, 1)); }
    }
    head.addSubview_(iconV);

    var tx = 12 + iszT + 8;
    var title = call(cls("UILabel").alloc(), "initWithFrame:", [tx, 0, Math.max(0, w - tx - TITLE_H), TITLE_H]);
    title.setText_(tr("apps"));
    title.setTextColor_(rgb(0.08, 0.09, 0.12, 1));
    try { title.setFont_(cls("UIFont").boldSystemFontOfSize_(15)); } catch (e4) {}
    head.addSubview_(title);

    var close = call(cls("UIView").alloc(), "initWithFrame:", [w - TITLE_H, 0, TITLE_H, TITLE_H]);
    close.setBackgroundColor_(clearColor());
    close.setUserInteractionEnabled_(true);
    var xdot = call(cls("UIView").alloc(), "initWithFrame:", [Math.round((TITLE_H - 26) / 2), Math.round((TITLE_H - 26) / 2), 26, 26]);
    xdot.setBackgroundColor_(rgb(0.93, 0.94, 0.96, 1));
    xdot.layer().setCornerRadius_(13);
    xdot.setUserInteractionEnabled_(false);
    var xlab = call(cls("UILabel").alloc(), "initWithFrame:", [0, 0, 26, 26]);
    xlab.setText_("✕");
    xlab.setTextAlignment_(1);
    xlab.setTextColor_(rgb(0.35, 0.37, 0.42, 1));
    try { xlab.setFont_(cls("UIFont").boldSystemFontOfSize_(12)); } catch (e5) {}
    xdot.addSubview_(xlab);
    close.addSubview_(xdot);
    head.addSubview_(close);

    // Nút xoay nội dung 90° (kế bên nút ✕)
    var rotate = call(cls("UIView").alloc(), "initWithFrame:", [w - 2 * TITLE_H, 0, TITLE_H, TITLE_H]);
    rotate.setBackgroundColor_(clearColor());
    rotate.setUserInteractionEnabled_(true);
    var rdot = call(cls("UIView").alloc(), "initWithFrame:", [Math.round((TITLE_H - 26) / 2), Math.round((TITLE_H - 26) / 2), 26, 26]);
    rdot.setBackgroundColor_(rgb(0.93, 0.94, 0.96, 1));
    rdot.layer().setCornerRadius_(13);
    rdot.setUserInteractionEnabled_(false);
    var rlab = call(cls("UILabel").alloc(), "initWithFrame:", [0, 0, 26, 26]);
    rlab.setText_("↻");
    rlab.setTextAlignment_(1);
    rlab.setTextColor_(rgb(0.35, 0.37, 0.42, 1));
    try { rlab.setFont_(cls("UIFont").boldSystemFontOfSize_(15)); } catch (eR5) {}
    rdot.addSubview_(rlab);
    rotate.addSubview_(rdot);
    head.addSubview_(rotate);
    panel.addSubview_(head);

    // Thanh tìm kiếm ứng dụng
    var searchH = 56;
    var searchWrap = call(cls("UIView").alloc(), "initWithFrame:", [12, TITLE_H + 8, w - 24, 40]);
    searchWrap.setBackgroundColor_(rgb(0.93, 0.94, 0.96, 1));
    searchWrap.setClipsToBounds_(true);
    searchWrap.setUserInteractionEnabled_(true);
    try { searchWrap.layer().setCornerRadius_(12); } catch (eSW) {}
    var searchIcon = cls("UIImageView").alloc().initWithFrame_([12, 10, 20, 20]);
    var mag = symbolImage("magnifyingglass");
    if (mag) {
      searchIcon.setImage_(mag);
      searchIcon.setContentMode_(1);
      searchIcon.setTintColor_(rgb(0.45, 0.47, 0.52, 1));
    }
    searchWrap.addSubview_(searchIcon);
    var search = call(cls("UITextField").alloc(), "initWithFrame:", [38, 0, w - 24 - 48, 40]);
    search.setBackgroundColor_(clearColor());
    try { search.setBorderStyle_(0); } catch (eSB) {}
    search.setPlaceholder_(tr("searchPlaceholder"));
    search.setTextColor_(rgb(0.08, 0.09, 0.12, 1));
    try { search.setFont_(cls("UIFont").systemFontOfSize_(15)); } catch (eSF) {}
    if (responds(search, "setClearButtonMode:")) call(search, "setClearButtonMode:", 1);
    if (responds(search, "setAutocorrectionType:")) call(search, "setAutocorrectionType:", 1);
    if (responds(search, "setAutocapitalizationType:")) call(search, "setAutocapitalizationType:", 0);
    if (responds(search, "setSpellCheckingType:")) call(search, "setSpellCheckingType:", 1);
    if (responds(search, "setReturnKeyType:")) call(search, "setReturnKeyType:", 6);
    searchWrap.addSubview_(search);
    panel.addSubview_(searchWrap);

    var scroll = call(cls("UIScrollView").alloc(), "initWithFrame:", [0, TITLE_H + searchH, w, h - searchH]);
    scroll.setBackgroundColor_(rgb(0.95, 0.96, 0.98, 1));
    scroll.setClipsToBounds_(true);
    scroll.setUserInteractionEnabled_(true);
    try {
      var sl = scroll.layer();
      sl.setCornerRadius_(24);
      if (responds(sl, "setMaskedCorners:")) sl.setMaskedCorners_(12);
      sl.setMasksToBounds_(true);
    } catch (eS2) {}
    if (responds(scroll, "setShowsVerticalScrollIndicator:")) call(scroll, "setShowsVerticalScrollIndicator:", true);
    if (responds(scroll, "setAlwaysBounceVertical:")) call(scroll, "setAlwaysBounceVertical:", true);
    panel.addSubview_(scroll);

    var resize = call(cls("UIView").alloc(), "initWithFrame:", [w - 38, h + TITLE_H - 38, 30, 30]);
    resize.setBackgroundColor_(clearColor());
    resize.setUserInteractionEnabled_(true);
    var rlbl = call(cls("UILabel").alloc(), "initWithFrame:", [2, 2, 26, 26]);
    rlbl.setText_("◢");
    rlbl.setTextAlignment_(2);
    rlbl.setTextColor_(rgb(0.55, 0.57, 0.62, 1));
    try { rlbl.setFont_(cls("UIFont").systemFontOfSize_(15)); } catch (eR) {}
    resize.addSubview_(rlbl);
    panel.addSubview_(resize);

    win.addSubview_(root);

    var isz2 = interfaceSize();
    var f = {
      launcher: true, key: "apps", def: APPS[0], win: win, root: root, panel: panel, head: head, halo: halo,
      title: title, close: close, resize: resize, holder: scroll, container: null,
      scene: null, ref: [w, h], hosts: [], w: w, h: h,
      ix: Math.round((isz2[0] - w) / 2), iy: Math.round((isz2[1] - h - TITLE_H) / 2),
      contentOrientation: st.orientation, gestures: {}, cells: [], taps: [], longs: [], sections: [], longAt: 0,
      langPop: null, langBtns: null, langCard: null,
      searchWrap: searchWrap, search: search, searchIcon: searchIcon, searchH: searchH,
      searchText: "", searchTimer: null, noResult: null, prevKey: null,
      placeholder: null, winW: w, winH: h + TITLE_H
    };

    function addAppCell(app, section, tag) {
      var cell = call(cls("UIView").alloc(), "initWithFrame:", [0, 0, 72, 96]);
      cell.setTag_(tag);
      cell.setBackgroundColor_(clearColor());
      cell.setUserInteractionEnabled_(true);
      var iv = call(cls("UIImageView").alloc(), "initWithFrame:", [0, 4, 48, 48]);
      iv.setClipsToBounds_(true);
      try { iv.layer().setCornerRadius_(12); } catch (eC) {}
      var icon = iconImage(app.bundle);
      if (icon) { iv.setImage_(icon); iv.setContentMode_(2); }
      else {
        var appSym = symbolImage("app.fill");
        if (appSym) { iv.setImage_(appSym); iv.setContentMode_(1); iv.setTintColor_(rgb(0.55, 0.57, 0.62, 1)); }
      }
      cell.addSubview_(iv);
      var lab = call(cls("UILabel").alloc(), "initWithFrame:", [0, 56, 72, 36]);
      lab.setText_(app.name);
      lab.setTextAlignment_(1);
      lab.setTextColor_(rgb(0.08, 0.09, 0.12, 1));
      try { lab.setFont_(cls("UIFont").systemFontOfSize_(11)); } catch (eL) {}
      if (responds(lab, "setNumberOfLines:")) call(lab, "setNumberOfLines:", 2);
      if (responds(lab, "setLineBreakMode:")) call(lab, "setLineBreakMode:", 4);
      cell.addSubview_(lab);
      var tap = cls("UITapGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
      var lp = null;
      var LP = cls("UILongPressGestureRecognizer");
      if (LP) { try { lp = LP.alloc().initWithTarget_action_(win, GESTURE_ACTION); } catch (eLP) {} }
      if (tap) {
        cell.addGestureRecognizer_(tap);
        f.taps.push({ g: tap, bundle: app.bundle, name: app.name });
        if (lp && responds(tap, "requireGestureRecognizerToFail:")) {
          try { tap.requireGestureRecognizerToFail_(lp); } catch (eRF) {}
        }
      }
      if (lp) {
        cell.addGestureRecognizer_(lp);
        f.longs.push({ g: lp, bundle: app.bundle, name: app.name });
      }
      scroll.addSubview_(cell);
      var obj = { view: cell, icon: iv, label: lab, bundle: app.bundle, name: app.name,
                  section: section, match: true, tag: tag };
      f.cells.push(obj);
      return obj;
    }

    var byBundle = {};
    for (var bi = 0; bi < apps.length; bi++) byBundle[apps[bi].bundle] = apps[bi];
    loadAppLists();
    var favApps = [], recApps = [];
    for (var fi = 0; fi < st.favorites.length; fi++) {
      var fa = byBundle[st.favorites[fi]];
      if (fa) favApps.push(fa);
    }
    for (var ri = 0; ri < st.recent.length; ri++) {
      var ra = byBundle[st.recent[ri]];
      if (ra && st.favorites.indexOf(ra.bundle) < 0) recApps.push(ra);
    }
    var sections = [];
    if (favApps.length) sections.push({ key: "favorites", title: tr("favorites"), apps: favApps, tagBase: 2000 });
    if (recApps.length) sections.push({ key: "recent", title: tr("recent"), apps: recApps, tagBase: 3000 });
    sections.push({ key: "all", title: tr("allApps"), apps: apps, tagBase: 1000 });
    for (var si = 0; si < sections.length; si++) {
      var sec = sections[si];
      var header = call(cls("UILabel").alloc(), "initWithFrame:", [0, 0, w, 24]);
      header.setText_(sec.title);
      header.setTextColor_(rgb(0.45, 0.47, 0.52, 1));
      try { header.setFont_(cls("UIFont").boldSystemFontOfSize_(12)); } catch (eHD) {}
      header.setHidden_(true);
      scroll.addSubview_(header);
      sec.header = header;
      sec.cells = [];
      for (var ai = 0; ai < sec.apps.length; ai++) {
        sec.cells.push(addAppCell(sec.apps[ai], sec.key, sec.tagBase + ai));
      }
      f.sections.push(sec);
    }

    var noRes = call(cls("UILabel").alloc(), "initWithFrame:", [12, 40, w - 24, 40]);
    noRes.setText_(tr("noResult"));
    noRes.setTextAlignment_(1);
    noRes.setTextColor_(rgb(0.55, 0.57, 0.62, 1));
    try { noRes.setFont_(cls("UIFont").systemFontOfSize_(14)); } catch (eNR) {}
    noRes.setHidden_(true);
    panel.addSubview_(noRes);
    f.noResult = noRes;

    st.floatAttaching = true;
    try {
      var pan = cls("UIPanGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
      if (pan) { f.gestures.pan = pan; head.addGestureRecognizer_(pan); }
      var tapClose = cls("UITapGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
      if (tapClose) { f.gestures.close = tapClose; close.addGestureRecognizer_(tapClose); }
      var rpan = cls("UIPanGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
      if (rpan) { f.gestures.resize = rpan; resize.addGestureRecognizer_(rpan); }
    } catch (eG) {}
    st.floatAttaching = false;

    return f;
  }

  function layoutLauncherGrid(f) {
    if (!f || !f.launcher || !f.holder || !f.sections) return;
    var pad = 12, gap = 8, cellH = 96, targetW = 72, headerH = 24;
    var cols = Math.max(3, Math.min(6, Math.floor((f.w - pad * 2 + gap) / (targetW + gap))));
    var cw = Math.floor((f.w - pad * 2 - gap * (cols - 1)) / cols);
    if (cw < 52) {
      cols = Math.max(2, cols - 1);
      cw = Math.floor((f.w - pad * 2 - gap * (cols - 1)) / cols);
    }
    var searching = !!(f.searchText && normSearch(f.searchText).trim());
    var y = pad, totalVisible = 0;
    for (var si = 0; si < f.sections.length; si++) {
      var sec = f.sections[si];
      var vis = [];
      for (var ci = 0; ci < sec.cells.length; ci++) {
        var cell = sec.cells[ci];
        var show = searching ? (sec.key === "all" && cell.match !== false) : (cell.match !== false);
        try { cell.view.setHidden_(!show); } catch (e0) {}
        if (show) vis.push(cell);
      }
      if (!vis.length) {
        try { sec.header.setHidden_(true); } catch (eH0) {}
        continue;
      }
      if (searching) {
        try { sec.header.setHidden_(true); } catch (eH1) {}
      } else {
        try { sec.header.setHidden_(false); sec.header.setFrame_([pad, y, Math.max(0, f.w - pad * 2), headerH]); } catch (eH2) {}
        y += headerH;
      }
      for (var vi = 0; vi < vis.length; vi++) {
        var vc = vis[vi];
        var r = Math.floor(vi / cols), c = vi % cols;
        var x = pad + c * (cw + gap), yy = y + r * (cellH + gap);
        vc.view.setFrame_([x, yy, cw, cellH]);
        var isz = Math.min(48, cw - 10);
        vc.icon.setFrame_([Math.round((cw - isz) / 2), 4, isz, isz]);
        try { vc.icon.layer().setCornerRadius_(Math.round(isz * 0.24)); } catch (e0) {}
        vc.label.setFrame_([0, 4 + isz + 6, cw, cellH - isz - 12]);
      }
      var rows = Math.ceil(vis.length / cols);
      y += rows * (cellH + gap);
      totalVisible += vis.length;
    }
    var contentH = (totalVisible === 0) ? pad * 2 : y + pad - gap;
    var scrollH = Math.max(0, f.h - (f.searchH || 0));
    if (responds(f.holder, "setContentSize:")) call(f.holder, "setContentSize:", [f.w, Math.max(scrollH, contentH)]);
    if (f.noResult) { try { f.noResult.setHidden_(!(searching && totalVisible === 0)); } catch (eNR) {} }
  }
  // ---------------- ngôn ngữ giao diện (vi / en) ----------------
  var LANG_TABLE = {
    vi: {
      apps: "Ứng dụng",
      searchPlaceholder: "Tìm ứng dụng...",
      favorites: "Yêu thích",
      recent: "Gần đây",
      allApps: "Tất cả ứng dụng",
      noResult: "Không tìm thấy ứng dụng",
      opening: "đang mở…",
      openFailed: "không hiện được - chạm để mở app",
      langTitle: "Chọn ngôn ngữ",
      langVi: "Tiếng Việt",
      langEn: "English",
      langHint: "Có thể đổi lại trong phần cài đặt."
    },
    en: {
      apps: "Apps",
      searchPlaceholder: "Search apps...",
      favorites: "Favorites",
      recent: "Recent",
      allApps: "All apps",
      noResult: "No apps found",
      opening: "opening…",
      openFailed: "could not open - tap to open app",
      langTitle: "Choose language",
      langVi: "Tiếng Việt",
      langEn: "English",
      langHint: "You can change it again in settings."
    }
  };
  function tr(key) {
    var t = LANG_TABLE[st.lang] || LANG_TABLE.vi;
    if (t[key] !== undefined) return t[key];
    return LANG_TABLE.vi[key] !== undefined ? LANG_TABLE.vi[key] : key;
  }
  function loadLang(force) {
    if (st.langLoaded && !force) return;
    st.langLoaded = true;
    var p = pref("lang");
    if (p === "English") { st.lang = "en"; st.langChosen = true; return; }
    if (p === "Tiếng Việt") { st.lang = "vi"; st.langChosen = true; return; }
    var v = storeRead("language");
    st.langChosen = (v === "vi" || v === "en");
    st.lang = (v === "en") ? "en" : "vi";
  }
  function setLang(lang) {
    st.lang = (lang === "en") ? "en" : "vi";
    st.langLoaded = true;
    st.langChosen = true;
    storeWrite("language", st.lang);
    log("ChatHeads: language " + st.lang);
  }
  function refreshLauncherTexts() {
    var f = st.launcher;
    if (!f) return;
    try { if (f.title) f.title.setText_(tr("apps")); } catch (e0) {}
    try { if (f.search) f.search.setPlaceholder_(tr("searchPlaceholder")); } catch (e1) {}
    try { if (f.noResult) f.noResult.setText_(tr("noResult")); } catch (e2) {}
    for (var si = 0; si < (f.sections || []).length; si++) {
      var sec = f.sections[si];
      var t = sec.key === "favorites" ? tr("favorites") : sec.key === "recent" ? tr("recent") : tr("allApps");
      try { sec.header.setText_(t); } catch (e3) {}
    }
    if (f.langPop) {
      // đổi ngôn ngữ khi popup còn mở: dựng lại popup
      try {
        var old = f.langPop; f.langPop = null; f.langBtns = null; f.langCard = null;
        old.removeFromSuperview();
        buildLanguagePopup(f.win, f);
      } catch (e4) {}
    }
  }
  function buildLanguagePopup(win, f) {
    var overlay = call(cls("UIView").alloc(), "initWithFrame:", [0, 0, f.w, f.h + TITLE_H]);
    overlay.setBackgroundColor_(rgb(0, 0, 0, 0.45));
    overlay.setUserInteractionEnabled_(true);
    overlay.setTag_(9000);
    var cw = Math.min(280, Math.max(220, f.w - 48));
    var ch = 196;
    var card = call(cls("UIView").alloc(), "initWithFrame:", [Math.round((f.w - cw) / 2), Math.round((f.h + TITLE_H - ch) / 2), cw, ch]);
    card.setBackgroundColor_(rgb(1, 1, 1, 1));
    card.setClipsToBounds_(true);
    card.setUserInteractionEnabled_(true);
    try { card.layer().setCornerRadius_(18); } catch (eC) {}
    overlay.addSubview_(card);

    var title = call(cls("UILabel").alloc(), "initWithFrame:", [16, 18, cw - 32, 24]);
    title.setText_(tr("langTitle"));
    title.setTextAlignment_(1);
    title.setTextColor_(rgb(0.08, 0.09, 0.12, 1));
    try { title.setFont_(cls("UIFont").boldSystemFontOfSize_(16)); } catch (eT) {}
    card.addSubview_(title);

    var hint = call(cls("UILabel").alloc(), "initWithFrame:", [16, 44, cw - 32, 18]);
    hint.setText_(tr("langHint"));
    hint.setTextAlignment_(1);
    hint.setTextColor_(rgb(0.55, 0.57, 0.62, 1));
    try { hint.setFont_(cls("UIFont").systemFontOfSize_(11)); } catch (eH) {}
    if (responds(hint, "setNumberOfLines:")) call(hint, "setNumberOfLines:", 2);
    card.addSubview_(hint);

    var btns = [];
    var codes = ["vi", "en"];
    for (var i = 0; i < codes.length; i++) {
      var code = codes[i];
      var btn = call(cls("UIView").alloc(), "initWithFrame:", [16, 74 + i * 50, cw - 32, 42]);
      btn.setBackgroundColor_(code === "vi" ? rgb(0.50, 0.34, 0.88, 1) : rgb(0.93, 0.94, 0.96, 1));
      btn.setClipsToBounds_(true);
      btn.setUserInteractionEnabled_(true);
      try { btn.layer().setCornerRadius_(12); } catch (eB) {}
      var blab = call(cls("UILabel").alloc(), "initWithFrame:", [0, 0, cw - 32, 42]);
      blab.setText_(tr(code === "vi" ? "langVi" : "langEn"));
      blab.setTextAlignment_(1);
      blab.setTextColor_(code === "vi" ? rgb(1, 1, 1, 1) : rgb(0.08, 0.09, 0.12, 1));
      try { blab.setFont_(cls("UIFont").boldSystemFontOfSize_(15)); } catch (eL2) {}
      btn.addSubview_(blab);
      var tap = cls("UITapGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
      if (tap) {
        btn.addGestureRecognizer_(tap);
        btns.push({ g: tap, lang: code });
      }
      card.addSubview_(btn);
    }
    f.langPop = overlay;
    f.langBtns = btns;
    f.langCard = card;
    panelAdd(f.panel, overlay);
    layoutLanguagePopup(f);
    return overlay;
  }
  function panelAdd(panel, v) { try { panel.addSubview_(v); } catch (e) {} }
  function layoutLanguagePopup(f) {
    if (!f || !f.langPop) return;
    var W = f.w, H = f.h + TITLE_H;
    try { f.langPop.setFrame_([0, 0, W, H]); } catch (e0) {}
    var cw = Math.min(280, Math.max(220, W - 48)), ch = 196;
    try { f.langCard.setFrame_([Math.round((W - cw) / 2), Math.round((H - ch) / 2), cw, ch]); } catch (e1) {}
  }
  function chooseLanguage(f, code) {
    setLang(code);
    var pop = f && f.langPop;
    if (pop) { try { pop.removeFromSuperview(); } catch (e0) {} }
    if (f) { f.langPop = null; f.langBtns = null; f.langCard = null; }
    refreshLauncherTexts();
  }

  function normSearch(s) {
    try { return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
    catch (e) { return String(s).toLowerCase(); }
  }
  var appStore = null;
  function appDefaults() {
    if (appStore) return appStore;
    try {
      var D = cls("NSUserDefaults");
      if (!D) return null;
      var d = null;
      try { d = D.alloc().initWithSuiteName_("com.tweakhay.chatheads"); } catch (e0) {}
      if (!d) { try { d = call(D, "standardUserDefaults"); } catch (e1) {} }
      appStore = d;
    } catch (e2) {}
    return appStore;
  }
  function storeRead(key) {
    try {
      var d = appDefaults();
      if (d && responds(d, "stringForKey:")) {
        var v = call(d, "stringForKey:", key);
        return v ? String(v) : "";
      }
    } catch (e) {}
    return "";
  }
  function storeWrite(key, value) {
    try {
      var d = appDefaults();
      if (d && responds(d, "setObject:forKey:")) {
        call(d, "setObject:forKey:", String(value), key);
        if (responds(d, "synchronize")) call(d, "synchronize");
      }
    } catch (e) {}
  }
  function parseAppList(s) {
    var out = [], parts = String(s || "").split(",");
    for (var i = 0; i < parts.length; i++) {
      var v = parts[i].trim();
      if (v && out.indexOf(v) < 0) out.push(v);
    }
    return out;
  }
  function loadAppLists() {
    if (st.listsLoaded) return;
    st.listsLoaded = true;
    st.favorites = parseAppList(storeRead("favorites"));
    st.recent = parseAppList(storeRead("recent"));
  }
  function saveAppLists() {
    storeWrite("favorites", (st.favorites || []).join(","));
    storeWrite("recent", (st.recent || []).join(","));
  }
  function rememberRecent(bundle) {
    if (!bundle) return;
    loadAppLists();
    var i = st.recent.indexOf(bundle);
    if (i >= 0) st.recent.splice(i, 1);
    st.recent.unshift(bundle);
    if (st.recent.length > 6) st.recent.length = 6;
    saveAppLists();
  }
  function toggleFavorite(bundle) {
    if (!bundle) return;
    loadAppLists();
    var i = st.favorites.indexOf(bundle);
    if (i >= 0) { st.favorites.splice(i, 1); log("ChatHeads: favorite removed " + bundle); }
    else { st.favorites.unshift(bundle); log("ChatHeads: favorite added " + bundle); }
    saveAppLists();
  }

  function filterLauncher(f, query) {
    if (!f || !f.launcher) return;
    var q = normSearch(query || "").trim();
    var searching = q.length > 0;
    var n = 0;
    for (var i = 0; i < f.cells.length; i++) {
      var cell = f.cells[i];
      var hit;
      if (searching) {
        hit = cell.section === "all" && (normSearch(cell.name).indexOf(q) >= 0 || normSearch(cell.bundle).indexOf(q) >= 0);
      } else {
        hit = true;
      }
      cell.match = hit;
      try { cell.view.setHidden_(!hit); } catch (e0) {}
      if (hit) n++;
    }
    if (f.noResult) { try { f.noResult.setHidden_(!(searching && n === 0)); } catch (e1) {} }
    layoutLauncherGrid(f);
  }
  function pollLauncherSearch(f) {
    if (!f || st.launcher !== f || !f.search) return;
    var t = "";
    try { t = String(call(f.search, "text") || ""); } catch (e) {}
    if (t !== f.searchText) { f.searchText = t; filterLauncher(f, t); log("ChatHeads: search " + t); }
  }

  function openLauncher() {
    if (!st.on) return;
    if (st.launcher) { closeLauncher(); return; }
    if (!st.scene) return;
    // Chọn app khác thì đóng cửa sổ app đang mở (kể cả bàn phím) cho gọn.
    if (st.float) { try { closeFloat(true); } catch (eCF) {} }
    var apps = installedApps();
    log("ChatHeads: launcher open apps=" + apps.length);
    var win = st.launcherWin;
    if (!win) {
      var C = cls("UIWindow");
      if (!C) return;
      try { win = call(C.alloc(), "initWithWindowScene:", st.scene); } catch (e) { win = null; }
      if (!win) { try { win = call(C.alloc(), "initWithFrame:", [0, 0, 100, 100]); } catch (e2) { win = null; } }
      if (!win) return;
      try {
        win.setWindowLevel_(LAUNCHER_LEVEL);
        win.setBackgroundColor_(clearColor());
        win.setTag_(LTAG);
        win.setHidden_(true);
      } catch (e3) {}
      whenGone(win, "setHidden:", 1);
      st.launcherWin = win;
    }
    try { win.setTag_(LTAG); win.setWindowLevel_(LAUNCHER_LEVEL); } catch (eR) {}
    var f = buildLauncherPanel(win, apps);
    if (!f) return;
    st.launcher = f;
    layoutFloat(f);
    clampFloat(f);
    try { win.setHidden_(!!st.locked); } catch (e4) {}
    if (!st.locked) {
      try {
        var app = cls("UIApplication") ? cls("UIApplication").sharedApplication() : null;
        f.prevKey = call(app, "keyWindow");
        if (responds(win, "makeKeyWindow")) win.makeKeyWindow();
        else if (responds(win, "makeKeyAndVisible")) win.makeKeyAndVisible();
        log("ChatHeads: launcher key=" + (call(win, "isKeyWindow") ? 1 : 0));
      } catch (eK) {}
    }
    if (f.search) {
      try {
        f.searchTimer = every(0.15, guard("launcherSearch", function () { pollLauncherSearch(f); }));
      } catch (eT) {}
    }
    loadLang();
    if (!st.langChosen) {
      try { buildLanguagePopup(win, f); } catch (eLP) {}
    }
    anim(f.root, "transform.scale", 0.82, 1, 0.22, "easeOut");
    anim(f.root, "opacity", 0, 1, 0.16, "easeOut");
  }

  function closeLauncher() {
    var f = st.launcher;
    if (!f) return;
    st.launcher = null;
    if (f.searchTimer) { try { f.searchTimer(); } catch (eST) {} f.searchTimer = null; }
    try { if (f.search) call(f.search, "resignFirstResponder"); } catch (eSR) {}
    try { if (f.win) call(f.win, "endEditing:", true); } catch (eSE) {}
    try { if (f.win) f.win.setHidden_(true); } catch (e) {}
    try { if (f.prevKey && responds(f.prevKey, "makeKeyWindow")) f.prevKey.makeKeyWindow(); } catch (ePK) {}
    try { if (f.root) f.root.removeFromSuperview(); } catch (e2) {}
    f.cells = [];
    f.taps = [];
    f.longs = [];
    f.sections = [];
    f.langPop = null;
    f.langBtns = null;
    f.langCard = null;
  }

  function openAppFloat(bundle, name) {
    if (!bundle) return;
    rememberRecent(bundle);
    var def = { key: bundle, name: name || bundle, bundle: bundle,
                color: [0.20, 0.45, 0.95], symbol: "app.fill", url: "" };
    var b = { key: bundle, def: def };
    if (floatEnabled()) openFloat(b);
    else openApp(b);
  }

  // ---------------- cảm ứng (gesture recognizer) ----------------
  // Toạ độ tuyệt đối (màn hình dựng đứng) = gốc cửa sổ + toạ độ trong cửa sổ. Cửa sổ di chuyển
  // theo ngón tay nên phép cộng này vẫn đúng dù toạ độ trong cửa sổ thay đổi.
  function gestureAbs(b, g) {
    try {
      var p = g.locationInView_(b.win);
      var f = b.win.frame();
      if (p && f) return [f[0] + p[0], f[1] + p[1]];
    } catch (e) {}
    return null;
  }

  function panEvent(b, g) {
    var state = 0;
    try { state = Number(g.state()); } catch (e) {}
    if (state === 1) {                      // Began
      var p = gestureAbs(b, g);
      if (!p) return;
      st.drag = { key: b.key, startX: p[0], startY: p[1], bx: b.center[0], by: b.center[1], moved: 0 };
      try { b.view.setAlpha_(Math.max(baseOpacity(), 0.9)); } catch (e2) {}
      anim(b.view, "transform.scale", 1, 1.12, 0.12, "easeOut");
    } else if (state === 2) {               // Changed
      var d = st.drag;
      if (!d || d.key !== b.key) return;
      var q = gestureAbs(b, g);
      if (!q) return;
      var nx = d.bx + (q[0] - d.startX);
      var ny = d.by + (q[1] - d.startY);
      var dx = nx - d.bx, dy = ny - d.by;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > d.moved) d.moved = dist;
      var half = b.size / 2;
      nx = clamp(nx, marginX() + half, st.sw - marginX() - half);
      ny = clamp(ny, marginTop() + half, st.sh - marginBottom() - half);
      b.center = [nx, ny];
      placeWindow(b);
    } else if (state === 3 || state === 4) { // Ended / Cancelled
      var d2 = st.drag;
      if (!d2 || d2.key !== b.key) return;
      st.drag = null;
      try { b.view.setAlpha_(baseOpacity()); } catch (e3) {}
      clampBubble(b, state === 3);
      anim(b.view, "transform.scale", 1.12, 1, 0.16, "easeInEaseOut");
      if (state === 3) haptic();
    }
  }

  function tapEvent(b, g) {
    var state = 0;
    try { state = Number(g.state()); } catch (e) {}
    if (state === 3) {
      // discrete gesture: action gọi lúc Recognized/Ended. Mở cửa sổ nổi bằng after() để hook trả
      // về ngay, không giữ SpringBoard chờ. Tắt "float" thì mở app toàn màn hình như cũ.
      try { pop(b.view, 1.2, true); } catch (e0) {}
      log("ChatHeads: tap " + b.def.name + " (float=" + (floatEnabled() ? "on" : "off") + ")");
      after(0.02, guard("tap", function () {
        if (b.def && b.def.launcher) openLauncher();
        else if (floatEnabled()) openFloat(b);
        else openApp(b);
      }));
    }
  }

  // ---------------- vòng làm mới ----------------
  function tick() {
    if (!st.on || !st.ready) return;
    try {
      var pW = st.sw, pH = st.sh, pO = st.orientation, pF = st.windowFollows;
      if (!ensureScene()) return;
      refreshGeometry();
      if (!st.synced && st.scene) { st.synced = true; syncBubbles(); }
      if (pW !== st.sw || pH !== st.sh || pO !== st.orientation || pF !== st.windowFollows) {
        log("ChatHeads: geometry " + st.sw + "x" + st.sh + " orientation=" + st.orientation +
            " sceneOrientation=" + (st.sceneOrientation || 0) + " windowFollows=" + st.windowFollows);
        var oldIsz = pF ? [pW, pH] : [pH, pW];
        var newIsz = interfaceSize();
        for (var k2 in st.bubbles) {
          var b = st.bubbles[k2];
          var ip = toInterfacePoint(b.center[0], b.center[1], pF, pW, pH, pO);
          var half = b.size / 2;
          var relX = ip[0] / Math.max(1, oldIsz[0]);
          var relY = ip[1] / Math.max(1, oldIsz[1]);
          var nx, ny;
          if (pref("snap")) {
            nx = ip[0] < oldIsz[0] / 2 ? marginX() + half : newIsz[0] - marginX() - half;
            ny = clamp(relY * newIsz[1], marginTop() + half, newIsz[1] - marginBottom() - half);
          } else {
            nx = clamp(relX * newIsz[0], marginX() + half, newIsz[0] - marginX() - half);
            ny = clamp(relY * newIsz[1], marginTop() + half, newIsz[1] - marginBottom() - half);
          }
          var wp = interfaceToWindowPoint(nx, ny);
          b.center = [wp[0], wp[1]];
          try { b.view.setTransform_(bubbleTransform()); } catch (e2) {}
          clampBubble(b, true);
        }
        avoidOverlap();
        applyLook();
        if (st.float) {
          var fo = st.float;
          var oldFIsz = pF ? [pW, pH] : [pH, pW];
          var newFIsz = interfaceSize();
          var oldWinFrame = null;
          try { oldWinFrame = fo.win.frame(); } catch (eWF) {}
          var relCx = 0.5, relCy = 0.5;
          if (oldWinFrame && oldFIsz[0] > 0 && oldFIsz[1] > 0) {
            var oldIp = toInterfacePoint(oldWinFrame[0] + oldWinFrame[2] / 2,
                                         oldWinFrame[1] + oldWinFrame[3] / 2,
                                         pF, pW, pH, pO);
            relCx = oldIp[0] / oldFIsz[0];
            relCy = oldIp[1] / oldFIsz[1];
          }
          if (fo.scene) {
            fo.ref = freeformFloat(fo) ? interfaceSize() : floatSceneFrame(fo.scene);
            fo.contentOrientation = contentOrientationFor(fo.scene);
            fo.kbSaved = null;
            if (!fo.userSized) {
              var fsz = floatSizeFor(fo.ref, contentOrientationFor(fo.scene));
              fo.w = fsz[0]; fo.h = fsz[1];
            } else {
              // Kéo tự do: chỉ giữ cửa sổ trong màn hình, không ép lại theo tỉ lệ nội dung.
              var fizz = interfaceSize();
              var maxW = Math.max(MIN_FLOAT_W, fizz[0] - 16);
              var maxH = Math.max(MIN_FLOAT_H, fizz[1] - 16 - TITLE_H);
              fo.w = Math.round(clamp(fo.w, 140, maxW));
              fo.h = Math.round(clamp(fo.h, 100, maxH));
            }
          }
          var newIp = [relCx * newFIsz[0], relCy * newFIsz[1]];
          var newWp = toWindowPoint(newIp[0], newIp[1], st.windowFollows, st.sw, st.sh, st.orientation);
          setFloatScreenCenter(fo, newWp[0], newWp[1]);
          try { fo.win.setHidden_(!!st.locked); } catch (e2) {}
          if (fo.scene && fo.lastOrientation !== st.orientation) {
            fo.lastOrientation = st.orientation;
            if (freeformFloat(fo)) syncFreeformOrientation(fo, true);
            else applySceneOrientation(fo.scene, st.orientation);
          }
          clampFloat(fo, true);
          updateKeyboardLayout(fo);
        }
        if (st.launcher) {
          var oldL = pF ? [pW, pH] : [pH, pW];
          var newL = interfaceSize();
          var oldLFrame = null;
          try { oldLFrame = st.launcher.win.frame(); } catch (eLF) {}
          var lRelX = 0.5, lRelY = 0.5;
          if (oldLFrame && oldL[0] > 0 && oldL[1] > 0) {
            var oldLIp = toInterfacePoint(oldLFrame[0] + oldLFrame[2] / 2,
                                          oldLFrame[1] + oldLFrame[3] / 2,
                                          pF, pW, pH, pO);
            lRelX = oldLIp[0] / oldL[0];
            lRelY = oldLIp[1] / oldL[1];
          }
          st.launcher.contentOrientation = st.orientation;
          if (!st.launcher.userSized) {
            var lsz = launcherSize();
            st.launcher.w = lsz[0]; st.launcher.h = lsz[1];
          }
          var newLIp = [lRelX * newL[0], lRelY * newL[1]];
          var newLWp = toWindowPoint(newLIp[0], newLIp[1], st.windowFollows, st.sw, st.sh, st.orientation);
          setFloatScreenCenter(st.launcher, newLWp[0], newLWp[1]);
          clampFloat(st.launcher);
        }
      }
      // Khoá máy và huy hiệu đổi chậm hơn: kiểm tra cách quãng để bớt lời gọi sang SpringBoard.
      if ((st.ticks % 2) === 0) {
        var locked = isLocked();
        if (locked !== st.locked) {
          st.locked = locked;
          applyLook();
          if (st.float) { try { st.float.win.setHidden_(!!st.locked); } catch (e4) {} }
          if (st.kbWin) { try { st.kbWin.setHidden_(!!st.locked || !st.kbHosts.length); } catch (e5) {} }
          if (st.launcherWin) { try { st.launcherWin.setHidden_(!!st.locked || !st.launcher); } catch (e6) {} }
        }
      }
      // Cửa sổ nổi: giữ scene foreground, đồng bộ layer (bàn phím có thể vừa hiện), và kiểm
      // tra app còn chạy hay không.
      if (st.float) {
        try {
          if (st.float.scene) setSceneForeground(st.float.scene, true);
          if (st.float.scene) {
            var coNow = contentOrientationFor(st.float.scene);
            var rfNow = freeformFloat(st.float) ? st.float.ref : floatSceneFrame(st.float.scene);
            if (freeformFloat(st.float)) {
              syncFreeformOrientation(st.float, false);
            } else if (coNow !== st.orientation && (st.ticks - (st.float.lastApplyTick || 0)) > 8) {
              st.float.lastApplyTick = st.ticks;
              applySceneOrientation(st.float.scene, st.orientation);
            }
            if (!st.floatDrag && (coNow !== st.float.contentOrientation || rfNow[0] !== st.float.ref[0] || rfNow[1] !== st.float.ref[1])) {
              if (coNow !== st.float.contentOrientation) {
                logOnce("co:" + st.float.key + ":" + coNow,
                        "ChatHeads: content orientation " + coNow + " for " + st.float.def.name);
              }
              var oldFrame = floatWindowFrame(st.float);
              var wcx = oldFrame[0] + oldFrame[2] / 2;
              var wcy = oldFrame[1] + oldFrame[3] / 2;
              st.float.contentOrientation = coNow;
              st.float.ref = rfNow;
              if (!st.float.userSized) {
                var nsz = floatSizeFor(rfNow, coNow);
                st.float.w = nsz[0]; st.float.h = nsz[1];
              }
              setFloatScreenCenter(st.float, wcx, wcy);
              clampFloat(st.float, true);
            }
            if (freeformFloat(st.float) && st.float.scene && !st.floatDrag && !st.floatResize &&
                st.float.freeSceneOk && st.float.freeW &&
                (st.ticks - (st.float.freeDriftAt || -100)) > 8) {
              // Nếu hệ thống trả scene về khung màn hình (hoặc app tự đổi), ép lại khung kéo tự do.
              var sfNow = sceneFrameForBuffer(st.float.freeW, st.float.freeH);
              var realSf = floatSceneFrame(st.float.scene);
              if (realSf[0] !== sfNow[0] || realSf[1] !== sfNow[1]) {
                layoutFloatContent(st.float);
              }
            }
            if (!st.floatDrag && !st.floatResize && !st.float.kbSaved && st.float.scene &&
                !freeformFloat(st.float)) {
              var curAspect = st.float.w / st.float.h;
              var wantAspect = contentAspectFor(st.float);
              if (wantAspect > 0 && Math.abs(curAspect - wantAspect) > 0.06) {
                fitFloatToContent(st.float);
              }
            }
          }
          updateKeyboardLayout(st.float);
          if (st.floatDirty || (st.ticks % 3) === 0) {
            st.floatDirty = false;
            var sc = sceneForBundle(st.float.def.bundle);
            if (sc) st.float.scene = sc;
            refreshFloatLayers(false);
            if (!sc && !appRunning(st.float.def.bundle) && (st.ticks % 6) === 0) {
              logOnce("floatGone:" + st.float.key, "ChatHeads: app for the floating window is gone - closing it");
              closeFloat(true);
            }
            // Cửa sổ nổi vẫn chưa có layer nào: đánh thức app lại (tối đa 2 lần); sau đó giữ
            // cửa sổ kèm lời nhắc, không tự đóng để người dùng khỏi bị "chuyển hướng" bất ngờ.
            if (st.float && !floatHasContent(st.float)) {
              updateFloatPlaceholder();
              if (!st.floatFallback && (st.ticks - st.floatSinceTick) > 12) {   // ~7 s
                if (st.floatTries < 2 && !st.launching[st.float.def.bundle]) {
                  st.floatTries++;
                  st.floatSinceTick = st.ticks;
                  log("ChatHeads: float still empty for " + st.float.def.bundle +
                      " - waking it again (" + st.floatTries + "/2)");
                  startWake({ def: st.float.def, key: st.float.key, rewake: true });
                } else if (st.floatTries >= 2) {
                  // Không tự mở app toàn màn hình nữa (trước đây làm người dùng bị "chuyển hướng"):
                  // giữ cửa sổ, đổi lớp phủ thành lời nhắc; chạm vào đó mới mở app.
                  st.floatFallback = true;
                  log("ChatHeads: no scene layer was drawn for " + st.float.def.bundle +
                      " after 2 wakes - keeping the window with a hint");
                  updateFloatPlaceholder(tr("openFailed"));
                }
              }
            } else if (st.float && floatHasContent(st.float) && st.float.placeholder) {
              updateFloatPlaceholder();
            }
          }
        } catch (e6) {}
      }
      // Chờ app vừa được khởi động: giữ scene foreground và hết hạn thì thôi.
      for (var lb in st.launching) {
        try {
          var sc2 = sceneForBundle(lb);
          if (sc2) setSceneForeground(sc2, true);
        } catch (e7) {}
      }
      if ((st.ticks % 4) === 0) refreshBadges();
      st.ticks++;
    } catch (e3) {
      logOnce("tick", "ChatHeads: tick: " + errText(e3));
    }
  }

  function turnOn() {
    st.on = true;
    st.ready = true;
    loadLang();
    loadAppLists();
    st.locked = isLocked();
    cleanupOldWindows();
    st.synced = false;
    if (ensureScene()) {
      st.synced = true;
      syncBubbles();
      applyLook();
    }
    if (!st.timer) st.timer = every(0.6, tick);
  }

  function turnOff() {
    st.on = false;
    try { closeAllFloats(); } catch (e) {}
    try { closeLauncher(); } catch (eL) {}
    releaseAllKeepAlive();
    teardown();
  }

  // ---------------- hook cảm ứng ----------------
  // UIKit gọi [cửa sổ addGestureRecognizer:recognizer] khi recognizer của ta nhận ra cử chỉ.
  // Nhận ra cửa sổ (qua tag) và recognizer của tweak; các lời gọi khác đi tiếp bản gốc.
  hook("UIWindow", "addGestureRecognizer:", function (self, orig, g) {
    try {
      if (!st.attaching && !st.floatAttaching && g) {
        var tag = Number(self.tag());
        // 1) bong bóng
        var key = st.byTag[tag];
        if (key) {
          var rec = st.wins[key];
          var isPan = rec && rec.gestures.pan && g.isEqual_(rec.gestures.pan);
          var isTap = rec && rec.gestures.tap && g.isEqual_(rec.gestures.tap);
          if (isPan || isTap) {
            var b = st.on ? st.bubbles[key] : null;
            if (b) {
              if (isPan) panEvent(b, g); else tapEvent(b, g);
            }
            // addGestureRecognizer: trả về void. Với hook void, jinsb gọi bản gốc khi kết quả là
            // falsy (undefined/null/false); trả true để lời gọi "giả" này không được thực thi.
            return true;
          }
        }
        // 2) cửa sổ nổi: kéo thanh tiêu đề, chạm nút đóng
        if (tag === FTAG && st.float && st.on) {
          if (floatGesture(st.float, g)) return true;
        }
        if (tag === LTAG && st.launcher && st.on) {
          if (floatGesture(st.launcher, g)) return true;
        }
      }
    } catch (e) {}
    return orig(g);
  });

  // ---------------- hook quyền nổi/đổi kích thước ----------------
  // Giống MilkyWay: app trong cửa sổ nổi phải được SpringBoard coi là Medusa-capable thì
  // mới cho scene nhận frame/kích thước mới. Chỉ trả true cho đúng app đang được host.
  hook("SBApplication", "isMedusaCapable", function (self, orig) {
    try {
      var b = "";
      try { if (responds(self, "bundleIdentifier")) b = String(self.bundleIdentifier() || ""); } catch (e0) {}
      if (b && st.floatBundle && b === st.floatBundle) return true;
    } catch (e1) {}
    return orig();
  });

  // ---------------- hook giữ scene sống ----------------
  // Giống MilkyWay/SplitFloat: hệ thống sẽ hạ scene xuống background (và tháo layer) khi app
  // không còn là app chính. Với app đang mở trong cửa sổ nổi, ép foreground = YES và đặt
  // deactivationReasons = 0 để scene luôn ở trạng thái vẽ.
  //
  // Lưu ý: orig() không đối số sẽ gọi lại bản gốc với ĐÚNG các tham số gốc, nên completion
  // (một block, script không truyền được) vẫn tới bản gốc nguyên vẹn. Vì vậy ở đây gọi
  // orig(settingsMới, ctx) - tham số thứ 3 (completion) giữ nguyên từ frame gốc.
  hook("FBScene", "updateSettings:withTransitionContext:completion:", function (self, orig, settings, ctx) {
    try {
      if (settings && keepForSceneId(sceneId(self))) {
        var mut = null;
        try { mut = settings.mutableCopy(); } catch (e0) {}
        if (mut && responds(mut, "setForeground:")) {
          call(mut, "setForeground:", true);
          return orig(mut, ctx);
        }
      }
    } catch (e1) {}
    return orig();
  });

  hook("UIMutableApplicationSceneSettings", "setDeactivationReasons:", function (self, orig, reasons) {
    try {
      if (reasons !== 0) {
        var sid = "";
        try { if (responds(self, "persistenceIdentifier")) sid = String(self.persistenceIdentifier() || ""); } catch (e0) {}
        if (keepForSceneId(sid)) return orig(0);
      }
    } catch (e1) {}
    return orig(reasons);
  });

  // Scene của app trong cửa sổ nổi vừa đổi layer (ví dụ bàn phím hiện): chỉ đánh dấu, việc dựng
  // lại host view làm trong tick (so sánh chữ ký layer để không dựng lại vô ích).
  hook("FBSceneLayerManager", "_setLayers:", function (self, orig, layers) {
    var r = orig(layers);
    try { if (st.on && st.float) st.floatDirty = true; } catch (e0) {}
    return r;
  });

  // iOS 26: _UISceneHostingActivationStateHostComponent cũng quyết định scene có được vẽ.
  // Nếu nó định tắt foreground và app đang được giữ, giữ lại.
  hook("_UISceneHostingActivationStateHostComponent", "setForeground:", function (self, orig, fg) {
    try {
      if (!fg) {
        var hostScene = null;
        try { hostScene = self.hostScene(); } catch (e0) {}
        var sid = "";
        try { if (hostScene) sid = String(call(hostScene, "identifier") || ""); } catch (e1) {}
        if (!sid) { try { if (hostScene) sid = String(call(hostScene, "persistentIdentifier") || ""); } catch (e2) {} }
        if (!sid) {
          try {
            var tok = hostScene ? call(hostScene, "identityToken") : null;
            if (tok) sid = String(call(tok, "identifier") || "");
          } catch (e3) {}
        }
        if (keepForSceneId(sid)) return orig(true);
      }
    } catch (e2) {}
    return orig(fg);
  });

  onPrefs(function () {
    if (!st.on || !st.ready) return;
    try {
      var prevLang = st.lang;
      loadLang(true);
      refreshLauncherTexts();
      if (prevLang !== st.lang) log("ChatHeads: language " + st.lang + " (settings)");
      if (ensureScene()) { st.synced = true; syncBubbles(); }
      applyLook();
    } catch (e) { logOnce("prefs", "ChatHeads: prefs: " + errText(e)); }
  });

  onSwitch(function (on) {
    try {
      if (on) turnOn(); else turnOff();
    } catch (e) { logOnce("switch", "ChatHeads: switch: " + errText(e)); }
  });

  // ---------------- bắt đầu ----------------
  try {
    log("ChatHeads 1.8.21 on " + device.model + " (iOS " + device.system + ") floatPref=" + floatEnabled() +
        " sceneManager=" + (sceneManager() ? "yes" : "none") +
        " hostContainer=" + (cls("_UISceneLayerHostContainerView") ? "yes" : "none") +
        " assertClass=" + (cls("RBSAssertion") ? "yes" : "none") +
        " passThrough=" + (cls("SBFTouchPassThroughWindow") ? "yes" : "none"));
    turnOn();
  } catch (e) {
    log("ChatHeads: start: " + errText(e));
  }
})();
