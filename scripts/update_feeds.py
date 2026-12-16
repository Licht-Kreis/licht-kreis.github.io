import json, hashlib, re, datetime, pathlib, urllib.request, concurrent.futures
from html.parser import HTMLParser
from urllib.parse import urljoin
import xml.etree.ElementTree as ET
FEEDS={'ReCadence':'ReCadence_EN','Ananta':'Ananta_EN','Miresi':'Miresi_en','NTE':'NTE_GL'}
path=pathlib.Path('archive/feeds.json')
class Content(HTMLParser):
 def __init__(self,base): super().__init__(convert_charrefs=True); self.base=base; self.text=[]; self.media=[]; self.skip=0
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag in ('script','style'): self.skip+=1
  if tag in ('p','br','div'): self.text.append('\n')
  if tag in ('img','video','source') and a.get('src'): self.add(a['src'],'image' if tag=='img' else 'video',a.get('poster'))
 def handle_endtag(self,tag):
  if tag in ('script','style'): self.skip=max(0,self.skip-1)
 def handle_data(self,data):
  if not self.skip:self.text.append(data)
 def add(self,u,t,poster=None):
  u=urljoin(self.base,u)
  if u.startswith(('https://','http://')) and not any(m['url']==u for m in self.media):self.media.append(dict(url=u,type=t,poster=urljoin(self.base,poster) if poster else None))
def fetch(pair):
 name,account=pair; base=f'https://nitter.netbub.com/{account}/rss'; req=urllib.request.Request(base,headers={'User-Agent':'LichtKreisRSS/1.0'})
 with urllib.request.urlopen(req,timeout=30) as r: root=ET.fromstring(r.read(8_000_000))
 out=[]
 for item in root.findall('./channel/item'):
  link=item.findtext('link',''); title=item.findtext('title',''); guid=item.findtext('guid') or link or title; parser=Content(base); parser.feed(item.findtext('{http://purl.org/rss/1.0/modules/content/}encoded') or item.findtext('description',''))
  for e in item.iter():
   local=e.tag.split('}')[-1]; u=e.get('url'); mime=e.get('type',''); medium=e.get('medium','')
   if u and local in ('enclosure','content','thumbnail'):
    if mime.startswith('video/') or medium=='video':parser.add(u,'video')
    elif mime.startswith('image/') or medium=='image' or local=='thumbnail':parser.add(u,'image')
  metrics={}
  for e in item:
   k=e.tag.split('}')[-1].lower()
   if k in ('likes','comments','replies','retweets','reposts') and (e.text or '').strip().isdigit():metrics[k]=int(e.text)
  out.append(dict(id=hashlib.sha256((name+guid).encode()).hexdigest()[:24],channel=name,title=title,text=''.join(parser.text).strip() or title,link=link,date=item.findtext('pubDate',''),media=parser.media,metrics=metrics))
 if not out:raise ValueError('No RSS items returned')
 return out
old=json.loads(path.read_text()) if path.exists() else {'posts':[]}; posts={p['id']:p for p in old['posts']}; errors=[]; successes=0
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
 jobs={pool.submit(fetch,p):p[0] for p in FEEDS.items()}
 for job,name in jobs.items():
  try:
   for p in job.result():posts[p['id']]=p
   successes+=1
  except Exception as e:errors.append(f'{name}: unavailable'); print(name,repr(e))
from email.utils import parsedate_to_datetime
def date(p):
 try:return parsedate_to_datetime(p['date']).timestamp()
 except:return 0
result=dict(updated=datetime.datetime.now(datetime.timezone.utc).isoformat() if successes else old.get('updated'),posts=sorted(posts.values(),key=date,reverse=True)[:1200],errors=errors)
path.write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
