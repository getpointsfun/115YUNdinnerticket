#!/usr/bin/env python3
"""把 venue-base.js(共用底圖繪製)同步貼進 venue-map.html 與 seatmap-embed.js 的 BASE-BEGIN/BASE-END 之間。改底圖只要改 venue-base.js,再跑這支。"""
import re,pathlib
root=pathlib.Path(__file__).resolve().parent.parent
base=(root/'seat-backend/venue-base.js').read_text(encoding='utf8').strip()
for f in ['venue-map.html','seatmap-embed.js']:
    p=root/f;s=p.read_text(encoding='utf8')
    s2=re.sub(r'/\*BASE-BEGIN\*/.*?/\*BASE-END\*/',lambda m:'/*BASE-BEGIN*/\n'+base+'\n/*BASE-END*/',s,flags=re.S)
    p.write_text(s2,encoding='utf8');print(f,'ok' if s2!=s or '/*BASE-BEGIN*/' in s else 'no marker')
