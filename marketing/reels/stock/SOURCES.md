# Shared stock library (Mixkit free licence, not committed)

Reels 06–08 link `media/` here. Re-download into `media/` before rendering:

```bash
cd marketing/reels/stock && mkdir -p media && cd media
for i in 14830 1808 23712 23727 24063 25575 32028 32845 39780 39782 39839 39852 39854 41174 43831 4508 45460 45922 45953 46021 46900 4763 48960 51392 51394 51406 5598 5601 5754 9075; do curl -sfLo v$i.mp4 "https://assets.mixkit.co/videos/$i/$i-720.mp4"; done
for i in 281 282 349 369 738 876; do curl -sfLo m$i.mp3 "https://assets.mixkit.co/music/$i/$i.mp3"; done
```

Browse a clip at https://mixkit.co/free-stock-video/ (search the number).
