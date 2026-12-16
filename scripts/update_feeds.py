"""RSS discovery and bounded, best-effort FxTwitter/Nitter enrichment."""
import json, hashlib, re, datetime, pathlib, urllib.request, os, time, urllib.error
from html.parser import HTMLParser
from urllib.parse import urljoin, unquote, urlparse
from email.utils import parsedate_to_datetime
import xml.etree.ElementTree as ET
FEEDS={'ReCadence':'ReCadence_EN','Ananta':'Ananta_EN','Miresi':'Miresi_en','NTE':'NTE_GL'}
BASE='https://nitter.netbub.com/'
PATH=pathlib.Path('archive/feeds.json')
THUMB=re.compile(r'/(?:amplify_video_thumb|ext_tw_video_thumb|tweet_video_thumb)/')
VIDEO=re.compile(r'\.(?:mp4|webm|m3u8)(?:[?&#]|$)',re.I)
def now(): return datetime.datetime.now(datetime.timezone.utc)
def get(url, timeout=12):
 with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'LichtKreisArchive/3.5','Accept':'*/*'}),timeout=timeout) as r:
  data=r.read(8_000_001)
  if len(data)>8_000_000: raise ValueError('Response too large')
  return data

def safe(u,base=BASE):
 u=urljoin(base,u or '')
 return u if urlparse(u).scheme=='https' and urlparse(u).hostname else None

def media(u,t='image',poster=None,base=BASE):
 u=safe(u,base)
 if not u:return None
 p=urlparse(u)
 if p.hostname in {urlparse(b).hostname for b in providers()} and p.path.startswith('/pic/'):
  raw=unquote(p.path[5:]); raw=raw if raw.startswith('https://') else 'https://'+raw if raw.startswith(('pbs.twimg.com/','video.twimg.com/')) else 'https://pbs.twimg.com/'+raw
  if urlparse(raw).hostname in ('pbs.twimg.com','video.twimg.com'):u=raw
 if urlparse(u).path in ('','/'):return None
 if VIDEO.search(u):t='video'
 elif THUMB.search(u):t='video-thumbnail'
 return dict(url=u,type=t,poster=safe(poster,base) if poster else None)

def unique(items):
 return list({m['url']:m for m in items if m}.values())
class Content(HTMLParser):
 def __init__(self,base):
  super().__init__();self.base=base;self.main=self.bucket();self.quotes=[];self.depth=0;self.skip=0;self.anchor=None;self.poster=None
 @staticmethod
 def bucket():return dict(parts=[],media=[],links=[])
 @property
 def b(self):return self.quotes[-1] if self.depth else self.main
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag in ('script','style'):self.skip+=1
  if self.skip:return
  if tag=='blockquote':
   if not self.depth:self.quotes.append(self.bucket())
   self.depth+=1
  if tag in ('p','br','div','hr'):self.b['parts'].append('\n')
  if tag=='a' and a.get('href'):
   self.anchor={'url':safe(a['href'],self.base),'label':''}
   if VIDEO.search(a['href']):self.b['media'].append(media(a['href'],'video',base=self.base))
  if tag=='video':self.poster=a.get('poster')
  if tag in ('img','video','source'):
   u=a.get('data-src') or a.get('src')
   if u:self.b['media'].append(media(u,'image' if tag=='img' else 'video',self.poster if tag!='img' else None,self.base))
 def handle_endtag(self,tag):
  if tag in ('script','style'):self.skip=max(0,self.skip-1)
  if self.skip:return
  if tag=='a' and self.anchor:
   if self.anchor['url'] and self.anchor['label'].strip():self.b['links'].append(self.anchor)
   self.anchor=None
  if tag=='blockquote':self.depth=max(0,self.depth-1)
  if tag in ('p','div'):self.b['parts'].append('\n')
  if tag=='video':self.poster=None
 def handle_data(self,s):
  if not self.skip:
   self.b['parts'].append(s)
   if self.anchor:self.anchor['label']+=s
 def finish(self,b):return dict(text=re.sub(r'\n{3,}','\n\n',''.join(b['parts'])).strip(),media=unique(b['media']),links=b['links'])
def identity(link):
 m=re.search(r'/([^/]+)/status/(\d+)',urlparse(link).path)
 return (m[1],m[2]) if m else ('','')
def key(p):return (p['channel'],identity(p.get('link',''))[1] or p['id'])
def parse(name,raw,base=BASE):
 root=ET.fromstring(raw);out=[]
 for item in root.findall('./channel/item'):
  link=item.findtext('link','');title=item.findtext('title','');guid=item.findtext('guid') or link or title;author,tid=identity(link)
  c=Content(base);c.feed(item.findtext('description',''));b=c.finish(c.main)
  for e in item.iter():
   if e.tag.split('}')[-1] in ('enclosure','content','thumbnail') and e.get('url'):
    mime=e.get('type','');typ='video' if mime.startswith('video/') or e.get('medium')=='video' else 'image';b['media'].append(media(e.get('url'),typ,base=base))
  b['media']=unique(b['media']);b['text']=b['text'] or title
  out.append(dict(id=hashlib.sha256((name+guid).encode()).hexdigest()[:24],channel=name,title=title,link=link,date=item.findtext('pubDate',''),author=item.findtext('{http://purl.org/dc/elements/1.1/}creator') or author,tweet_id=tid,quotes=[c.finish(q) for q in c.quotes],metrics={},**b))
 if not out:raise ValueError('Empty RSS')
 return out

def normalize(p):
 p['media']=unique(media(m.get('url'),m.get('type','image'),m.get('poster')) for m in p.get('media',[]));p['tweet_id']=identity(p.get('link',''))[1];return p

def merge(old,new):
 if not old:return normalize(new)
 result={**old,**new,'id':old['id'],'metrics':{**old.get('metrics',{}),**new.get('metrics',{})}}
 # Retain recovered streams even when RSS only supplies thumbnails.
 result['media']=unique(new.get('media',[])+[m for m in old.get('media',[]) if m.get('type')=='video']) or old.get('media',[])
 if any(m.get('type')=='video' for m in result['media']):
  posters={m.get('poster') for m in result['media'] if m.get('type')=='video'}
  result['media']=[m for m in result['media'] if m.get('type')!='video-thumbnail' or m.get('url') not in posters]
 return normalize(result)

def enrich(p):
 author,tid=identity(p.get('link',''));videos=[];metrics={};provider=None
 if not tid:return
 try:
  data=json.loads(get(f'https://api.fxtwitter.com/{author}/status/{tid}'));t=data.get('tweet') or {}
  if str(t.get('id'))!=tid:raise ValueError('Unexpected tweet ID')
  for v in (t.get('media') or {}).get('videos',[]):
   u=v.get('url');m=media(u,'video',v.get('thumbnail_url')) if u else None
   if m and urlparse(m['url']).hostname=='video.twimg.com' and VIDEO.search(m['url']):videos.append(m)
  for k in ('likes','replies','retweets','quotes','views'):
   if type(t.get(k)) is int:metrics[k]=t[k]
  avatar=(t.get('author') or {}).get('avatar_url')
  if avatar and urlparse(avatar).hostname=='pbs.twimg.com':p['avatar']=avatar
  provider='FxTwitter'
 except Exception as e:print('FxTwitter',tid,type(e).__name__)
 if not videos and any(m['type']=='video-thumbnail' for m in p['media']):
  try:
   # Only accept streams explicitly present in the individual Nitter page.
   c=Content(BASE);c.feed(get(BASE+author+'/status/'+tid).decode('utf-8','replace'))
   candidates=[m for m in unique(c.main['media']) if m['type']=='video' and urlparse(m['url']).hostname in ('video.twimg.com','nitter.netbub.com')]
   # Avoid assigning unrelated thread videos: require matching media ID from RSS poster.
   ids={m['url'].split('/')[4] for m in p['media'] if THUMB.search(m['url']) and len(m['url'].split('/'))>4}
   videos=[m for m in candidates if any('/'+i+'/' in unquote(m['url']) for i in ids)]
   if videos:provider='Nitter HTML'
  except Exception as e:print('Nitter HTML',tid,type(e).__name__)
 if videos:
  p['media']=unique([m for m in p['media'] if m['type']!='video-thumbnail']+videos) if len(videos)>=sum(m['type']=='video-thumbnail' for m in p['media']) else unique(p['media']+videos)
 p.setdefault('metrics',{}).update(metrics)
 p['enrichment']={'attempted':now().isoformat(),'provider':provider}

def due(p):
 if not p.get('tweet_id'):return False
 try:return (now()-datetime.datetime.fromisoformat(p['enrichment']['attempted'])).total_seconds()>(86400 if not p.get('metrics') or any(m['type']=='video-thumbnail' for m in p['media']) else 7*86400)
 except (KeyError,ValueError,TypeError):return True

def date(p):
 try:return parsedate_to_datetime(p['date']).timestamp()
 except Exception:return 0

def providers():
 values=[BASE]+os.getenv('LK_RSS_FALLBACKS','https://xitter.cf/').split(',')
 return list(dict.fromkeys(v.strip().rstrip('/')+'/' for v in values if urlparse(v.strip()).scheme=='https' and urlparse(v.strip()).hostname and not urlparse(v.strip()).username and not urlparse(v.strip()).query and not urlparse(v.strip()).fragment))[:3]

def fetch_channel(n,a,base):
 raw=get(base+a+'/rss',timeout=25);root=ET.fromstring(raw);avatar=media(root.findtext('./channel/image/url'),base=base)
 return parse(n,raw,base),avatar['url'] if avatar and urlparse(avatar['url']).hostname=='pbs.twimg.com' else None

def retry_delay(e):
 value=e.headers.get('Retry-After','') if e.headers else ''
 try:return max(60,int(value))
 except ValueError:
  try:return max(60,int((parsedate_to_datetime(value)-now()).total_seconds()))
  except Exception:return 3600

def main():
 old=json.loads(PATH.read_text(encoding='utf-8')) if PATH.exists() else {'posts':[]};posts={};errors=[];success=0;channels=old.get('channels',{});health=old.get('rss_health',{});cooldowns=old.get('provider_cooldowns',{});last_success=old.get('last_rss_success');last_enrichment=old.get('last_enrichment');last_request=0
 for p in old['posts']:posts[key(p)]=merge(posts.get(key(p)),p)
 for n,a in FEEDS.items():
  h=health.setdefault(n,{});failures=[];h['last_attempt']=now().isoformat();h['status']='unavailable'
  for base in providers():
   if cooldowns.get(base,0)>now().timestamp():
    failures.append(urlparse(base).hostname+': cooldown until '+datetime.datetime.fromtimestamp(cooldowns[base],datetime.timezone.utc).isoformat());continue
   for attempt in range(2):
    time.sleep(max(0,3-(time.monotonic()-last_request)));last_request=time.monotonic()
    try:
     parsed,avatar=fetch_channel(n,a,base)
     if avatar:channels.setdefault(n,{})['avatar']=avatar
     for p in parsed:
      p['rss_provider']=base
      posts[key(p)]=merge(posts.get(key(p)),p)
     success+=1;last_success=now().isoformat();h.update(status='ok',last_success=last_success,provider=base,error=None);print(n,base,len(parsed),'posts');break
    except Exception as e:
     msg=f'HTTP {e.code} {e.reason}' if isinstance(e,urllib.error.HTTPError) else f'{type(e).__name__}: {e}'
     failures.append(urlparse(base).hostname+': '+msg);print(n,base,msg)
     if isinstance(e,urllib.error.HTTPError) and e.code in (403,429):
      cooldowns[base]=now().timestamp()+retry_delay(e);break
     transient=isinstance(e,(TimeoutError,urllib.error.URLError)) and (not isinstance(e,urllib.error.HTTPError) or e.code in (500,502,503,504))
     if attempt==0 and transient:time.sleep(4);continue
     break
   if h['status']=='ok':break
  if h['status']!='ok':
   h['error']='; '.join(failures);errors.append(n+': '+h['error'])
 items=sorted(posts.values(),key=date,reverse=True)[:1200]
 pending=sorted((p for p in items if due(p)),key=lambda p:(not any(m['type']=='video-thumbnail' for m in p['media']),bool(p.get('metrics')),p.get('enrichment',{}).get('attempted','')))
 for p in pending[:max(0,min(30,int(os.getenv('LK_ENRICH_LIMIT','12'))))]:
  enrich(p);last_enrichment=now().isoformat();time.sleep(.5)
 print(f'Archive 3.5: {len(items)} posts, {len(pending)} eligible for enrichment, {success}/{len(FEEDS)} feeds successful')
 result=dict(updated=now().isoformat(),posts=items,errors=errors,channels=channels,rss_health=health,last_rss_success=last_success,last_enrichment=last_enrichment,provider_cooldowns={b:t for b,t in cooldowns.items() if t>now().timestamp() and b in providers()})
 tmp=PATH.with_suffix('.tmp');tmp.write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8');tmp.replace(PATH)
if __name__=='__main__':main()
