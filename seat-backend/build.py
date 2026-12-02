#!/usr/bin/env python3
"""把 seat-src.html + ../seatmap-embed.js + ../seatmap.json 合成可直接貼進 Apps Script 的 seat.html"""
import json,re,os
here=os.path.dirname(os.path.abspath(__file__));root=os.path.dirname(here)
src=open(os.path.join(here,'seat-src.html'),encoding='utf-8').read()
emb=open(os.path.join(root,'seatmap-embed.js'),encoding='utf-8').read()
emb=re.sub(r'^/\*!.*?\*/\s*','',emb,count=1,flags=re.S)           # 去掉檔頭說明(內含 </script> 字樣)
assert '</script' not in emb.lower()
data=json.load(open(os.path.join(root,'seatmap.json'),encoding='utf-8'))
keep={'tables':[{k:t[k] for k in ('id','number','kind','area','group','seats','x','y','rot','w','h')} for t in data['tables']],
      'tents':data['tents'],'stalls':data['stalls'],'food':data['food'],'admin':data['admin'],'landmarks':data['landmarks'],'zones':data.get('zones',[])}
js=json.dumps(keep,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
out=src.replace('/*EMBED*/',emb).replace('/*SEATMAP*/null',js)
open(os.path.join(here,'seat.html'),'w',encoding='utf-8').write(out)
print('seat.html',len(out),'bytes')
