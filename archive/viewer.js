/* Media viewer. Keep large files out of storage and fetch bytes only on demand. */
function createViewer() {
  const words = {
    favorites: ['Favorites','Favoritos','Favoriten','お気に入り'],
    add: ['Add to favorites','Añadir a favoritos','Zu Favoriten hinzufügen','お気に入りに追加'],
    remove: ['Remove from favorites','Quitar de favoritos','Aus Favoriten entfernen','お気に入りから削除'],
    link: ['Copy media link','Copiar enlace al archivo','Medienlink kopieren','リンクをコピー'],
    copy: ['Copy image','Copiar imagen','Bild kopieren','画像をコピー'],
    frame: ['Copy video frame','Copiar fotograma','Videobild kopieren','フレームをコピー'],
    download: ['Download media','Descargar archivo','Datei herunterladen','ダウンロード'],
    left: ['Rotate counterclockwise','Girar a la izquierda','Nach links drehen','左に回転'],
    right: ['Rotate clockwise','Girar a la derecha','Nach rechts drehen','右に回転'],
    reset: ['Reset position','Restablecer posición','Ansicht zurücksetzen','位置をリセット'],
    plus: ['Zoom in','Acercar','Vergrößern','拡大'],
    minus: ['Zoom out','Alejar','Verkleinern','縮小'],
    done: ['Copied','Copiado','Kopiert','コピーしました'],
    wait: ['Preparing file…','Preparando archivo…','Datei wird vorbereitet…','準備中…'],
    failed: ['Unable to copy. Try the original file.','No se pudo copiar. Prueba con el original.','Kopieren fehlgeschlagen. Original öffnen.','コピーできません。元のファイルを開いてください。'],
    saveFail: ['Download unavailable. Save from the source.','Guarda el archivo desde el enlace.','Datei über die Quelle speichern.','元のファイルから保存してください。'],
    open: ['Open file','Abrir archivo','Datei öffnen','ファイルを開く'],
    size: ['Size unavailable','Tamaño no disponible','Größe unbekannt','サイズ不明'],
    resolution: ['Resolution unavailable','Resolución no disponible','Auflösung unbekannt','解像度不明'],
    storage: ['Favorites are temporary. Local storage unavailable.','Favoritos temporales. Almacenamiento no disponible.','Favoriten nur temporär gespeichert.','一時的なお気に入りです。保存できません。'],
    empty: ['Select the heart in the viewer to favorite media.','Pulsa el corazón del visor para añadir favoritos.','Medien mit dem Herz im Betrachter speichern.','ビューアのハートでお気に入りに追加できます。']
  };
  const t = key => words[key][['en','es-419','de','ja'].indexOf(currentLocale())] || words[key][0];
  Object.assign(GLYPHS, {
    heart:'<path d="M12 21 3.9 13a5.7 5.7 0 0 1 8.1-8 5.7 5.7 0 0 1 8.1 8Z"/>',
    link:'<path d="M9 15l6-6M10 6l2-2a5.7 5.7 0 1 1 8 8l-3 3M14 18l-2 2a5.7 5.7 0 0 1-8-8l3-3"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
    left:'<path d="M3 4v6h6M3 10a9 9 0 1 1 1 7"/>',
    right:'<path d="M21 4v6h-6m6 0a9 9 0 1 0-1 7"/>',
    reset:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/><rect x="8" y="9" width="8" height="6" rx="1"/>',
    plus:'<path d="M4 12h16M12 4v16"/>', minus:'<path d="M4 12h16"/>'
  });
  const stage = $('light-stage'), box = $('lightbox'), feedback = $('light-feedback');
  const key = 'lk-media-favorites';
  const favorites = new Map(), sizes = new Map(), buttons = {};
  let current, messageTimer;
  function note(text, source = false) {
    clearTimeout(messageTimer);
    feedback.replaceChildren(document.createTextNode(text));
    if (source && current) {
      const link = el('a', t('open'));
      link.href = current.item.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      feedback.append(link);
    }
    feedback.hidden = false;
    if (!source) messageTimer = setTimeout(() => {feedback.hidden = true;}, 2500);
  }
  function readFavorites(rows) {
    if (!Array.isArray(rows)) return;
    favorites.clear();
    for (const row of rows) {
      const [item] = parseMediaItems({media:[row]});
      if (item) favorites.set(item.url, {url:item.url, type:item.type, poster:item.poster, link:safeHttpsUrl(row.link)});
    }
  }
  try {readFavorites(JSON.parse(localStorage.getItem(key)));} catch { /* optional */ }
  const list = () => Array.from(favorites.values());
  function persistFavorites() {
    try {localStorage.setItem(key, JSON.stringify(list()));}
    catch {if (box.open) note(t('storage')); else showToast(t('storage'));}
    label();
  }
  function toggleFavorite() {
    const {item,post} = current;
    if (favorites.has(item.url)) favorites.delete(item.url);
    else favorites.set(item.url, {url:item.url, type:item.type, poster:item.poster, link:safeHttpsUrl(post?.link)});
    persistFavorites();
    if (api.collection) {
      lightItems = list().reverse();
      if (!lightItems.length) return closeDialog(box);
      lightIndex = Math.min(lightIndex, lightItems.length-1);
      renderLightbox();
    }
  }
  $('favorites').onclick = () => {
    if (!favorites.size) return showToast(t('empty'));
    openLightbox(list().reverse(), 0, null, true);
  };
  function title(node, text) {
    node.title = text;
    node.setAttribute('aria-label',text);
  }
  function label() {
    decorate($('favorites'), 'heart', t('favorites') + ' · ' + favorites.size);
    const selected = favorites.has(current?.item.url);
    for (const [id,btn] of Object.entries(buttons)) {
      const name = id === 'heart' ? (selected ? 'remove' : 'add')
        : id === 'copy' && current?.video ? 'frame' : id;
      title(btn, t(name));
    }
    buttons.heart.setAttribute('aria-pressed', String(selected));
    title(fullscreenBtn, tr(box.classList.contains('gallery-expanded') ? 'dlg.exitFullscreen' : 'dlg.fullscreen'));
    for (const name of ['close','prev','next']) title($('light-'+name),tr('dlg.'+name));
    title(zoomText,t('reset'));
  }

  // Keep all operations tied to the attachment they started on.
  const request = (entry, method) => fetch(entry.item.url, {
    method, signal:entry.abort.signal, credentials:'omit', referrerPolicy:'no-referrer'
  });
  function sizeText(bytes) {
    const unit = Math.min(3, Math.floor(Math.log(bytes)/Math.log(1024)));
    return (bytes / 1024 ** unit).toLocaleString(currentLocale(), {maximumFractionDigits:2})
      + ' ' + ['B','KiB','MiB','GiB'][unit];
  }
  function reportSize(entry, bytes) {
    if (current !== entry || !Number.isSafeInteger(bytes) || bytes <= 0) return;
    sizes.set(entry.item.url,bytes);
    $('file-size').textContent = sizeText(bytes);
    $('file-size').title = bytes.toLocaleString(currentLocale()) + ' B';
  }
  async function bytes(entry) {
    const response = await request(entry,'GET');
    if (!response.ok) throw Error('Unavailable');
    const blob = await response.blob();
    if (!blob.size || !/^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm))$/.test(blob.type))
      throw Error('Unsupported file type');
    reportSize(entry,blob.size);
    return blob;
  }
  async function download(entry) {
    if (entry.stream) return note(t('saveFail'),true);
    const blob = await bytes(entry);
    if (entry !== current) return;
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    // Select a safe extension from the actual response, never a feed label.
    const ext = blob.type.split('/')[1].replace('jpeg','jpg');
    a.download = entry.name.replace(/\.(jpe?g|png|gif|webp|avif|webm|mp4)$/i,'') + '.' + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function png(entry) {
    let source;
    try {
      if (entry.video) {
        if (entry.stream || !entry.node.videoWidth) throw Error('No frame');
        // A separate anonymous seek keeps the original player's controls and playback intact.
        source = el('video');
        source.crossOrigin = 'anonymous';
        source.muted = true;
        source.playsInline = true;
        const time = entry.node.currentTime;
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('Frame unavailable')),10000);
          const end = fn => () => {clearTimeout(timer); fn();};
          source.onerror = end(reject);
          source.onloadedmetadata = () => {source.currentTime = time;};
          source.onseeked = end(resolve);
          entry.abort.signal.addEventListener('abort',end(reject),{once:true});
          source.src = entry.item.url;
        });
      } else {
        source = await createImageBitmap(await bytes(entry));
      }
      if (current !== entry) throw Error('Changed');
      const canvas = el('canvas');
      canvas.width = source.videoWidth || source.width;
      canvas.height = source.videoHeight || source.height;
      canvas.getContext('2d').drawImage(source,0,0);
      return await new Promise((resolve,reject) =>
        canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('Cannot encode')), 'image/png'));
    } finally {
      if (source?.tagName === 'VIDEO') {
        source.onloadedmetadata = source.onseeked = source.onerror = null;
        source.removeAttribute('src');
        source.load();
      } else source?.close?.();
    }
  }
  async function action(id) {
    const entry = current;
    if (!entry || buttons[id].disabled) return;
    buttons[id].disabled = true;
    try {
      if (id === 'link') await navigator.clipboard.writeText(entry.item.url);
      else {
        note(t('wait'));
        if (id === 'download') await download(entry);
        else {
          if (!navigator.clipboard?.write || !window.ClipboardItem) throw Error('Clipboard unavailable');
          const data = png(entry);
          data.catch(() => {});
          await navigator.clipboard.write([new ClipboardItem({'image/png':data})]);
        }
      }
      if (current === entry && id !== 'download') note(t('done'));
      else if (current === entry && !entry.stream) feedback.hidden = true;
    } catch {
      if (current === entry) note(t(id === 'download' ? 'saveFail' : 'failed'),true);
    } finally {
      if (current === entry) buttons[id].disabled = false;
    }
  }
  // Zoom is relative to the fitted view, including after a quarter turn.
  const pointers = new Map();
  let x=0, y=0, zoom=1, angle=0, swipe, width=0, height=0;
  function paint(motion = "step") {
    if (!current) return;
    const node = current.node;
    stage.dataset.motion = motion;
    const w = node.videoWidth || node.naturalWidth, h = node.videoHeight || node.naturalHeight;
    zoomText.textContent = Math.round(zoom*100) + '%';
    buttons.minus.disabled = zoom <= .25;
    buttons.plus.disabled = zoom >= 8;
    const disabled = () => {
      buttons.reset.disabled = zoomText.disabled = !x && !y && angle%360===0 && Math.abs(zoom-1)<1e-6;
    };
    if (!w || !h || !width || !height) return disabled();
    const sideways = angle % 180 !== 0;
    const bw = sideways ? h : w, bh = sideways ? w : h;
    const fit = Math.min(width/bw,height/bh,1);
    const limit = (pos,delta) => Math.sign(pos) * Math.min(Math.abs(pos),Math.max(0,delta/2));
    x = limit(x, bw*fit*zoom - width);
    y = limit(y, bh*fit*zoom - height);
    disabled();
    // Size the element once for the unrotated stage. Interpolate the new fit
    // together with each quarter turn so portrait images never jump in size.
    const base = Math.min(width/w,height/h,1);
    node.style.width = w*base + 'px';
    node.style.height = h*base + 'px';
    node.style.transform = 'translate(-50%,-50%) translate('+x+'px,'+y+'px) rotate('+angle+'deg) scale('+(zoom*fit/base)+')';
    stage.classList.toggle('magnified',zoom > 1);
  }
  function measure() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    paint('instant');
  }
  if (window.ResizeObserver) new ResizeObserver(measure).observe(stage);
  else window.addEventListener('resize',measure);
  function reset() {
    x=y=0;
    angle = Math.round(angle/360)*360;
    zoom=1;
    paint();
  }
  function rotate(amount) {
    angle += amount;
    x=y=0;
    paint();
  }
  function scale(value, anchor={x:0,y:0}, target=anchor, motion='step') {
    const next = Math.min(8,Math.max(.25,value));
    x = target.x - (anchor.x-x)*next/zoom;
    y = target.y - (anchor.y-y)*next/zoom;
    zoom = next;
    paint(motion);
  }
  function point(e) {
    const rect = stage.getBoundingClientRect();
    return {x:e.clientX-rect.left-rect.width/2, y:e.clientY-rect.top-rect.height/2};
  }
  function midpoint() {
    const [a,b] = [...pointers.values()];
    return b ? {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)} : a;
  }
  stage.addEventListener('wheel', e => {
    if (!current) return;
    e.preventDefault();
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1);
    const anchor = point(e);
    scale(zoom*Math.exp(-Math.max(-180,Math.min(180,delta))*.0025),anchor,anchor,'wheel');
  },{passive:false});
  stage.ondblclick = e => {
    if (current && !current.video) scale(zoom > 1 ? 1 : 2,point(e));
  };
  stage.onpointerdown = e => {
    if (!current || e.button !== 0 || pointers.size >= 2) return;
    // A single contact belongs to the native player. A second finger starts a pinch.
    if (current.video && zoom <= 1 && e.target.closest('video') && !pointers.size) {
      if (e.pointerType === 'touch') pointers.set(e.pointerId,point(e));
      swipe = null;
      return;
    }
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,point(e));
    swipe = pointers.size === 1 && zoom <= 1 && e.pointerType === 'touch' ? point(e) : null;
  };
  stage.onpointermove = e => {
    if (!pointers.has(e.pointerId)) return;
    const before = midpoint();
    pointers.set(e.pointerId,point(e));
    if (current?.video && zoom <= 1 && pointers.size === 1) return;
    const after = midpoint();
    scale(before.d ? zoom*after.d/before.d : zoom,before,after,'drag');
  };
  stage.onpointerup = e => {
    if (!pointers.delete(e.pointerId) || !swipe) return;
    const p = point(e), dx=p.x-swipe.x, dy=p.y-swipe.y;
    swipe = null;
    if (Math.abs(dx)>Math.max(60,Math.abs(dy)*1.5)) moveLightbox(dx<0 ? 1 : -1);
  };
  stage.onpointercancel = stage.onlostpointercapture = e => {
    pointers.delete(e.pointerId);
    swipe = null;
  };
  box.addEventListener('keydown',e => {
    if (e.target.closest('video,input') || e.altKey || e.ctrlKey || e.metaKey) return;
    const commands = {'+':'plus','=':'plus','-':'minus','0':'reset','[':'left',']':'right'};
    const name = commands[e.key];
    if (name) { e.preventDefault(); buttons[name].click(); }
  });

  // Separate hover feedback from activation, including keyboard activation.
  box.addEventListener('click',e=>{
    const btn = e.target.closest('button');
    const glyph = btn?.querySelector('.ui-icon');
    if (!glyph?.animate || btn.disabled || reducedMotion()) return;
    const metro = document.documentElement.dataset.theme === 'metro';
    const dir = btn.id === 'media-left' ? -1 : btn.id === 'media-right' ? 1 : 0;
    const accent = dir ? 'rotate('+dir*80+'deg)' :
      btn.id==='media-download' ? 'translateY(4px)' :
      btn.id==='media-heart' ? 'scale(1.36)' :
      metro ? 'perspective(80px) rotateX(38deg)' : 'translateY(-2px) scale(1.18)';
    glyph.getAnimations().filter(a=>a.id==='activate').forEach(a=>a.cancel());
    glyph.animate([{transform:'scale(.78)'},{transform:accent},{transform:'none'}],
      {id:'activate',duration:metro?225:350,easing:'cubic-bezier(.2,.7,.3,1)'});
  },true);

  function add(parent,id,handler) {
    const btn = button('',handler);
    btn.id = 'media-'+id;
    btn.append(icon(id));
    buttons[id] = btn;
    $(parent).append(btn);
  }
  add('file-actions','heart',toggleFavorite);
  for (const name of ['link','copy','download']) add('file-actions',name,() => action(name));
  add('image-tools','left',() => rotate(-90));
  add('image-tools','right',() => rotate(90));
  add('image-tools','minus',() => scale(zoom/1.25));
  const zoomText = button('100%', reset);
  zoomText.id = 'zoom-value';
  $('image-tools').append(zoomText);
  add('image-tools','plus',() => scale(zoom*1.25));
  add('image-tools','reset',reset);

  function clear() {
    current?.abort.abort();
    current = null;
    pointers.clear();
    swipe = null;
    clearTimeout(messageTimer);
    feedback.hidden = true;
    stage.classList.remove('magnified');
    $('video-links').replaceChildren();
    $('video-links').hidden = true;
  }
  function show(item,post) {
    const video = item.type === 'video', stream = video && VIDEO_RE.test(item.url);
    const url = new URL(item.url);
    let name = url.pathname.split('/').pop() || (video ? 'video' : 'image');
    try {name = decodeURIComponent(name);} catch { /* show original spelling */ }
    name = name.replace(/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'_').slice(0,180);
    const node = stage.querySelector(video ? 'video':'img');
    const entry = current = {node,item,post,video,stream,name,abort:new AbortController()};
    $('file-name').textContent = $('file-name').title = name;
    $('file-dim').textContent = t('resolution');
    $('file-size').textContent = t('size');
    $('file-size').title = '';
    $('video-links').hidden = !$('video-links').children.length;
    for (const id of ['copy','link','download']) buttons[id].disabled = false;
    label();
    angle = 0;
    reset();
    measure();
    function loaded() {
      if (current !== entry) return;
      const w = node.videoWidth || node.naturalWidth, h = node.videoHeight || node.naturalHeight;
      if (w && h) $('file-dim').textContent = w+' × '+h;
      measure();
    }
    node.draggable = false;
    node.addEventListener(video ? 'loadedmetadata':'load',loaded,{once:true});
    if (video) node.addEventListener('resize',loaded,{signal:entry.abort.signal});
    loaded();
    if (sizes.has(item.url)) reportSize(entry,sizes.get(item.url));
    else if (!stream) request(entry,'HEAD').then(response => {
      if (response.ok) reportSize(entry,Number(response.headers.get('content-length')));
    }).catch(() => { /* A host can allow display but withhold byte counts. */ });
  }
  const api = {collection:false, label, show, clear, list,
    restore(rows) { readFavorites(rows); persistFavorites(); }};
  return api;
}
