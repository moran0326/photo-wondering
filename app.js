import {icon,motif} from './icons.js';
const root=document.querySelector('#shell');
let data;
try{const r=await fetch('./archive.json',{cache:'no-store'});if(!r.ok)throw Error();data=await r.json();}catch{root.innerHTML='<div class="load-error"><h1>Unable to open the library</h1><p>Start the local server using Open-Photos.command, then reload.</p><button onclick="location.reload()">Try again</button></div>';throw Error('Archive could not be loaded');}
const {photos,links}=data;
const byId=id=>photos.find(p=>p.id===id), outgoing=id=>links.filter(l=>l.source===id), valid=id=>!!byId(id);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fmt=d=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'});
const month=d=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'});
const img=(p,attrs='',small=false)=>`<img src="${esc(small?(p.thumbnail||p.src):p.src)}" alt="${esc(p.alt)}" ${attrs}>`;
const button=(action,label,ic,cls='',attrs='')=>`<button class="${cls}" data-action="${action}" ${attrs}>${ic?icon(ic):''}${label?`<span>${label}</span>`:''}</button>`;
const ib=(action,label,ic,extra='')=>button(action,'',ic,'icon-button',`aria-label="${label}" title="${label}" ${extra}`);
const seedAlbums=Array.isArray(data.albums)?data.albums:[];
const storageKey='wandering.photos.v4.'+(data.datasetId||'library');
const defaultFavorites=Array.isArray(data.favoriteIds)?data.favoriteIds:[];
let stored={};try{stored=JSON.parse(localStorage.getItem(storageKey)||'{}')}catch{}
let favorites=new Set((stored.favorites||defaultFavorites).filter(valid)), archived=new Set((stored.archived||[]).filter(valid)), deleted=new Set((stored.deleted||[]).filter(valid));
let albums=(Array.isArray(stored.albums)?stored.albums:seedAlbums).filter(a=>a&&typeof a.name==='string'&&Array.isArray(a.ids)).map(a=>({...a,ids:a.ids.filter(valid)}));
let steps=Array.isArray(stored.steps)?stored.steps.filter((s,i)=>s&&valid(s.photo)&&(s.parent==null||(Number.isInteger(s.parent)&&s.parent<i))&&(!s.via||links.some(l=>l.id===s.via))):[];
let cursor=steps[stored.cursor]?stored.cursor:-1,lastVisits={};steps.forEach((s,i)=>lastVisits[s.photo]=i);if(stored.lastVisits&&typeof stored.lastVisits==='object')for(const [id,i] of Object.entries(stored.lastVisits)){if(steps[i]?.photo===id)lastVisits[id]=i;}if(cursor>=0)lastVisits[steps[cursor].photo]=cursor;
let libraryScroll=0;
let mode='library',section='library',current=null,tracing=false,query='',period='all',sortOrder='oldest',year='all',gridSize=stored.gridSize||4,selected=new Set(),selecting=false,infoOpen=false,menu=null,sideOpen=false,zoom=1,rotation=0,past=[],future=[],filter='all',currentAlbum=null;
function save(){try{const keep=steps.map((s,i)=>!byId(s.photo)?.imported?i:-1).filter(i=>i>=0), remap=new Map(keep.map((old,i)=>[old,i]));localStorage.setItem(storageKey,JSON.stringify({favorites:[...favorites].filter(id=>!byId(id)?.imported),archived:[...archived].filter(id=>!byId(id)?.imported),deleted:[...deleted].filter(id=>!byId(id)?.imported),albums:albums.map(a=>({...a,ids:a.ids.filter(id=>!byId(id)?.imported)})),steps:keep.map(i=>({...steps[i],parent:steps[i].parent==null?null:remap.get(steps[i].parent)??null})),cursor:remap.get(cursor)??-1,lastVisits:Object.fromEntries(Object.entries(lastVisits).filter(([id,i])=>remap.has(i)).map(([id,i])=>[id,remap.get(i)])),gridSize}));}catch{toast('Browser storage is full. Changes will remain in this tab.')}}
let toastTimer;
function toast(text,undo){clearTimeout(toastTimer);const el=document.querySelector('#toast');el.innerHTML=`<span>${esc(text)}</span>${undo?'<button id="undoAction">Undo</button>':''}`;el.classList.add('visible');if(undo)document.querySelector('#undoAction').onclick=()=>{undo();el.classList.remove('visible');};toastTimer=setTimeout(()=>el.classList.remove('visible'),4500);}
function available(p){return !deleted.has(p.id)}
function title(){if(currentAlbum)return albums.find(a=>a.id===currentAlbum)?.name||'Album';return {library:'Library',recents:'Recents',details:'Photo Details',favorites:'Favorites',albums:'Albums',places:'Places',archive:'Archive',trash:'Recently Deleted'}[section]||'Library'}
function navItem(id,label,ic,count){return `<button class="nav-item ${section===id&&!currentAlbum?'active':''}" data-section="${id}" ${section===id&&!currentAlbum?'aria-current="page"':''}>${icon(ic)}<span>${label}</span>${count!=null?`<small>${count}</small>`:''}</button>`}
function sidebar(){return `<aside class="sidebar ${sideOpen?'mobile-open':''}" aria-label="Library navigation"><div class="sidebar-brand">${icon('library')}<strong>Photos</strong>${ib('toggleSidebar','Close sidebar','sidebar')}</div><div class="nav-caption">Library</div>${navItem('library','All Photos','library')}${navItem('recents','Recents','clock')}${navItem('details','Photo Details','zoom',photos.filter(p=>p.details?.length&&available(p)&&!archived.has(p.id)).length)}${navItem('favorites','Favorites','heart',photos.filter(p=>favorites.has(p.id)&&available(p)).length)}${navItem('places','Places','pin')}<div class="nav-caption caption-with-action"><span>Albums</span>${ib('newAlbum','Create album','plus')}</div>${navItem('albums','All Albums','albums')}${albums.map(a=>`<button class="nav-item album-nav ${currentAlbum===a.id?'active':''}" data-album="${esc(a.id)}"><span class="album-mini">${a.ids.map(byId).find(p=>p&&available(p))?img(a.ids.map(byId).find(p=>p&&available(p))):icon('folder')}</span><span>${esc(a.name)}</span></button>`).join('')}<div class="nav-caption">Utilities</div>${navItem('archive','Archive','archive')}${navItem('trash','Recently Deleted','trash',deleted.size||null)}<div class="sidebar-bottom">${button('about','About this library','info','sidebar-about')}<span class="local-library">${icon('folder')} On this browser</span></div></aside>`}
function header(){const viewing=mode==='viewer';
 if(viewing)return `<header class="viewer-toolbar"><div class="toolbar-start">${ib('closeViewer','Back to library','back')}<div class="toolbar-photo-title"><strong>${esc(byId(current).title)}</strong><span>${fmt(byId(current).date)}</span></div></div><div class="viewer-actions">${ib('favorite',favorites.has(current)?'Remove from favorites':'Add to favorites','heart',favorites.has(current)?'aria-pressed="true"':'aria-pressed="false"')}${ib('info','Photo information','info',`aria-pressed="${infoOpen}"`)}${ib('zoom',zoom>1?'Fit photo':'Zoom in','zoom')}${ib('viewerMore','More photo actions','more','aria-haspopup="menu"')}${tracing?button('leave','Done',null,'text-button trace-done'):''}</div></header>`;
 return `<header class="library-toolbar"><div class="toolbar-start">${ib('toggleSidebar','Toggle sidebar','sidebar')}<div class="toolbar-title"><strong>${esc(title())}</strong><span>${photos.filter(p=>available(p)&&!archived.has(p.id)).length} photos</span></div></div>${section!=='albums'&&section!=='places'?`<div class="segmented" aria-label="Library grouping">${['years','months','all'].map(v=>`<button data-period="${v}" aria-pressed="${period===v}">${v==='all'?'All Photos':v[0].toUpperCase()+v.slice(1)}</button>`).join('')}</div>`:''}<div class="toolbar-end"><div class="density-control">${icon('minus')}<input id="density" type="range" min="3" max="7" value="${gridSize}" aria-label="Thumbnail density">${icon('plus')}</div>${ib('import','Import photos','upload')}${ib('select',selecting?'Cancel selection':'Select photos','check',`aria-pressed="${selecting}"`)}${ib('filters','View options','filter','aria-haspopup="menu"')}<label class="search-field">${icon('search')}<input id="search" type="search" aria-label="Search photos" placeholder="Search" value="${esc(query)}"></label></div></header>`}
function render(focus=false){document.querySelector('.popover-menu')?.remove();save();document.body.className=`product ${mode==='viewer'?'viewing':''} ${tracing&&mode==='viewer'?'exploring':''}`;root.innerHTML=`${sidebar()}<div class="workspace">${header()}<main id="app"></main></div>`;const app=document.querySelector('#app');if(mode==='viewer')renderViewer(app);else if(section==='albums'&&!currentAlbum)renderAlbums(app);else if(section==='places')renderPlaces(app);else renderLibrary(app);bindInputs();if(menu)renderMenu();if(focus)app.querySelector('[tabindex="-1"]')?.focus({preventScroll:true});}
function bindInputs(){const input=document.querySelector('#search');if(input)input.oninput=e=>{query=e.target.value;if(mode==='viewer')mode='library';menu=null;const pos=e.target.selectionStart;render();const field=document.querySelector('#search');field.focus();try{field.setSelectionRange(pos,pos)}catch{}};const density=document.querySelector('#density');if(density)density.oninput=e=>{gridSize=Number(e.target.value);document.querySelectorAll('.photo-grid').forEach(g=>g.style.setProperty('--columns',gridSize));save()};const y=document.querySelector('#yearFilter');if(y)y.onchange=e=>{year=e.target.value;render()};}
function filtered(){let list=photos.filter(p=>{if(section==='trash')return deleted.has(p.id);if(deleted.has(p.id))return false;if(section==='archive')return archived.has(p.id);if(section==='details')return p.details?.length&&!archived.has(p.id);if(section==='favorites')return favorites.has(p.id);if(currentAlbum)return albums.find(a=>a.id===currentAlbum)?.ids.includes(p.id);return !archived.has(p.id)});if(query)list=list.filter(p=>`${p.title} ${p.location} ${p.alt} ${p.date}`.toLowerCase().includes(query.toLowerCase()));if(year!=='all')list=list.filter(p=>p.date.startsWith(year));if(filter==='favorites')list=list.filter(p=>favorites.has(p.id));return list.sort((a,b)=>(section==='recents'||sortOrder==='newest'?-1:1)*(a.capturedAt||a.date).localeCompare(b.capturedAt||b.date));}
function tile(p){return `<div class="photo-tile ${selected.has(p.id)?'selected':''}" data-photo-id="${p.id}"><button class="photo-open" data-open="${p.id}" aria-label="${selecting?'Select':'Open'} ${esc(p.title)}, ${fmt(p.date)}">${img(p,'loading="lazy"',true)}<span class="photo-gradient"></span></button><button class="select-dot ${selected.has(p.id)?'checked':''}" data-select="${p.id}" aria-label="${selected.has(p.id)?'Deselect':'Select'} ${esc(p.title)}">${icon('check')}</button>${favorites.has(p.id)?`<span class="tile-heart" aria-label="Favorite">${icon('heart')}</span>`:''}</div>`}
function emptyState(heading,copy,ic='library'){return `<div class="empty-state">${icon(ic)}<h2>${heading}</h2><p>${copy}</p></div>`}
function renderLibrary(app){const list=filtered(),chronological=[...list].sort((a,b)=>(a.capturedAt||a.date).localeCompare(b.capturedAt||b.date)),years=[...new Set(photos.map(p=>p.date.slice(0,4)))].sort().reverse();
 app.innerHTML=`${selecting?`<div class="selection-bar"><span>${selected.size} selected</span><div>${button('selectAll','Select all',null,'text-button')}${ib('bulkFavorite','Favorite selected','heart')}${ib('addAlbum','Add selected to album','albums')}${section==='trash'?ib('restoreSelected','Restore selected','restore'):ib('trashSelected','Move selected to Recently Deleted','trash')}${button('select','Done',null,'text-button')}</div></div>`:''}<div class="library-heading"><div><h1 tabindex="-1">${query?`Search results`:esc(title())}</h1><p>${query?`${list.length} ${list.length===1?'result':'results'} for “${esc(query)}”`:currentAlbum?`${list.length} photos`:section==='trash'?'Photos stay here until you restore them.':section==='archive'?'Archived photos stay in your albums.':list.length?`${fmt(chronological[0].date)} – ${fmt(chronological.at(-1).date)}`:'Your photo library'}</p></div><div class="library-heading-actions">${currentAlbum?button('addAlbumPhotos','Add Photos','plus','subtle-button'):''}<select id="yearFilter" aria-label="Filter by year"><option value="all">All years</option>${years.map(y=>`<option ${year===y?'selected':''}>${y}</option>`).join('')}</select></div></div><div id="photoContent"></div><div class="library-status">${list.length} ${list.length===1?'Photo':'Photos'}<span>Photos stored locally in this library</span></div>`;
 const content=document.querySelector('#photoContent');
 if(!list.length){content.innerHTML=emptyState(query?'No results':section==='favorites'?'No favorites yet':section==='trash'?'No deleted photos':'No photos here',query?'Try a different title, place, object or year.':section==='favorites'?'Click the heart on a photo to keep it here.':'Photos you add will appear here.',section==='favorites'?'heart':'library');return}
 if(period==='years'){content.innerHTML=`<div class="year-grid">${[...new Set(list.map(p=>p.date.slice(0,4)))].map(y=>{const group=list.filter(p=>p.date.startsWith(y));return `<button class="year-card" data-year="${y}">${img(group.at(-1),'loading="lazy"',true)}<span><strong>${y}</strong><small>${group.length} photos</small></span></button>`}).join('')}</div>`;return}
 const groups=new Map();for(const p of list){const key=period==='months'?month(p.date):`${chronological[0].date.slice(0,4)}${chronological[0].date.slice(0,4)!==chronological.at(-1).date.slice(0,4)?' – '+chronological.at(-1).date.slice(0,4):''}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p)}
 content.innerHTML=[...groups].map(([label,items])=>`<section class="date-group"><div class="date-heading"><h2>${label}</h2><span>${period==='months'?[...new Set(items.map(p=>p.location))].slice(0,2).join(' · '):`${items.length} photos`}</span></div><div class="photo-grid" style="--columns:${gridSize}">${items.map(tile).join('')}</div></section>`).join('');}
function renderAlbums(app){app.innerHTML=`<div class="library-heading"><div><h1 tabindex="-1">Albums</h1><p>Your photos, organized your way</p></div>${button('newAlbum','New Album','plus','subtle-button')}</div><div class="album-grid">${albums.map(a=>{const items=a.ids.map(byId).filter(p=>p&&available(p));return `<button class="album-card" data-album="${esc(a.id)}"><span class="album-cover">${items.length?img(items[0],'loading="lazy"',true):icon('albums')}</span><strong>${esc(a.name)}</strong><small>${items.length} photos</small></button>`}).join('')}</div>`}
function renderPlaces(app){const locations=[...new Set(photos.filter(p=>available(p)&&!archived.has(p.id)).map(p=>p.location))];app.innerHTML=`<div class="library-heading"><div><h1 tabindex="-1">Places</h1><p>Browse by location</p></div></div><div class="album-grid">${locations.map(l=>{const items=photos.filter(p=>available(p)&&p.location===l);return `<button class="album-card" data-place="${esc(l)}"><span class="album-cover">${img(items[0],'loading="lazy"',true)}<span class="place-badge">${icon('pin')}</span></span><strong>${esc(l)}</strong><small>${items.length} photos</small></button>`}).join('')}</div>`}
function viewerList(){const items=filtered();if(current&&!items.some(p=>p.id===current)&&byId(current))items.push(byId(current));return items;}
function openPhoto(id){if(mode!=='viewer')libraryScroll=scrollY;current=id;mode='viewer';tracing=false;infoOpen=false;zoom=1;rotation=0;menu=null;render(true);window.scrollTo(0,0);}
function childVisits(i){return steps.map((s,j)=>s.parent===i?j:-1).filter(j=>j>=0)}
function ancestry(i){const a=[];while(i!=null&&i>=0){a.unshift(i);i=steps[i]?.parent}return a;}
function resumeIndex(){if(steps[cursor]?.photo===current)return cursor;const i=lastVisits[current];return steps[i]?.photo===current?i:-1}
function startTrace(fresh=false,draw=true){const existing=fresh?-1:resumeIndex();if(existing>=0){if(cursor!==existing){past=[];future=[];}cursor=existing;}else{steps.push({photo:current,via:null,parent:null});cursor=steps.length-1;past=[];future=[];}lastVisits[current]=cursor;tracing=true;zoom=1;infoOpen=false;menu=null;if(draw)render(true)}
function visit(i,record=true){if(!steps[i])return;if(record&&cursor>=0&&i!==cursor){past.push(cursor);future=[];}cursor=i;current=steps[i].photo;rotation=0;lastVisits[current]=i;mode='viewer';tracing=true;infoOpen=false;zoom=1;menu=null;render(true)}
function follow(id){
 const link=links.find(edge=>edge.id===id&&edge.source===current);
 if(!link||deleted.has(link.target))return;
 if(!tracing)startTrace(false,false);
 followFrom(cursor,link);
}
function followFrom(origin,link){
 if(deleted.has(link.target))return;
 let next=steps.findIndex(step=>step.parent===origin&&step.via===link.id);
 if(next<0){
  steps.push({photo:link.target,via:link.id,parent:origin});
  next=steps.length-1;
 }
 visit(next);
}
function collectionArrival(route){
 for(const stop of [...route].reverse()){
  const step=steps[stop];
  const link=links.find(edge=>edge.id===step.via&&edge.relation==='photo-detail');
  if(!link||steps[step.parent]?.photo!==link.source)continue;
  const source=byId(link.source);
  const anchor=source.details?.flatMap(detail=>detail.links)
   .map(id=>links.find(edge=>edge.id===id))
   .find(edge=>(edge.collection?.links??[edge.id]).includes(link.id));
  if(anchor&&available(source))return {anchor,source,origin:step.parent,selected:step.photo};
 }
}
function traceBack(){if(past.length){future.push(cursor);visit(past.pop(),false)}else if(steps[cursor]?.parent!=null){future.push(cursor);visit(steps[cursor].parent,false)}}
function traceForward(){if(future.length){past.push(cursor);visit(future.pop(),false)}else{const children=childVisits(cursor);if(children.length===1)visit(children[0]);else if(children.length>1)showBranchPicker(children)}}
function insight(l){return `<details class="connection-note"><summary>About this connection${icon('plus')}</summary><p>${esc(l.reveal)}</p></details>`}
function anotherVisits(){return steps.map((s,i)=>s.photo===current&&i!==cursor&&s.via?i:-1).filter(i=>i>=0)}
function traceCue(){
 const arrival=tracing?links.find(l=>l.id===steps[cursor]?.via):null;
 const options=outgoing(current).filter(l=>l.relation!=='photo-detail'&&!deleted.has(l.target)&&l.target!==arrival?.source);
 const distinct=options.filter((link,i)=>options.findIndex(other=>other.clue===link.clue)===i);
 const others=tracing?anotherVisits():[];
 if(!options.length&&!arrival&&!others.length)return '';
 const cue=l=>`<button class="trace-clue" data-link="${esc(l.id)}"><span>${esc(l.clue)}</span>${icon('forward')}</button>`;
 return `<section class="viewer-trace" aria-label="Photo traces">
  ${distinct.length?`<div class="trace-copy"><h2>Trace</h2>${cue(distinct[0])}
  ${distinct.length>1?`<details class="trace-alternatives"><summary>Other traces</summary>${distinct.slice(1).map(cue).join('')}</details>`:''}</div>`:''}
  ${arrival?`<div class="trace-arrival">${button('compare','Compare with previous',null,'trace-compare')}${others.length?button('arrivals','Other ways here','branch','trace-compare'):''}</div>`:''}
 </section>`;
}
function infoPanel(p){return `<aside class="info-panel" aria-label="Photo details"><div class="panel-top"><h2>Info</h2>${ib('info','Close photo information','close')}</div><div class="info-title">${icon('image')}<div><strong>${esc(p.title)}</strong><span>${p.imported?'Imported photo':'Fictional archive'}</span></div></div><dl><dt>Date</dt><dd>${fmt(p.date)}</dd>${p.capturedAt?.includes('T')?`<dt>Time</dt><dd>${esc(p.capturedAt.split('T')[1].slice(0,5))}</dd>`:''}<dt>Location</dt><dd>${esc(p.location)}</dd><dt>File</dt><dd>${esc(p.src.split('/').at(-1))}</dd><dt>Dimensions</dt><dd id="imageDimensions">Loading…</dd></dl><div class="info-albums"><span>Albums</span>${albums.filter(a=>a.ids.includes(p.id)).map(a=>`<button data-album="${a.id}">${icon('albums')}${esc(a.name)}</button>`).join('')||'<p>Not in an album</p>'}${button('addAlbum','Add to album','plus','text-button')}</div>${p.imported?'<p class="info-note">This import stays in this tab. It is not uploaded.</p>':''}</aside>`}
function renderViewer(app){const p=byId(current),route=tracing?ancestry(cursor):[],list=viewerList(),arrival=collectionArrival(route);
 app.innerHTML=`<div class="viewer-body ${infoOpen?'with-panel':''}"><section class="viewer-photo-area"><div class="photo-viewport ${zoom>1?'zoomed':''}" id="photoViewport" tabindex="-1" role="region" aria-label="${esc(p.title)}"><img id="mainPhoto" src="${esc(p.src)}" alt="${esc(p.alt)}" style="--zoom:${zoom};--rotation:${rotation}deg" draggable="false"><button class="image-nav prev" data-action="${tracing?'back':'prevPhoto'}" aria-label="${tracing?'Previous visited stop':'Previous photo'}" ${tracing&&!(past.length||steps[cursor]?.parent!=null)?'disabled':''}>${icon('back')}</button><button class="image-nav next" data-action="${tracing?'forward':'nextPhoto'}" aria-label="${tracing?(future.length?'Return to next visited stop':childVisits(cursor).length>1?'Choose explored branch':'Revisit explored branch'):'Next photo'}" ${tracing&&!future.length&&!childVisits(cursor).length?'disabled':''}>${icon('forward')}</button>${zoom>1?button('fit','Fit photo',null,'fit-button'):''}</div><div class="viewer-bottom"><div class="photo-location">${icon('pin')}<span>${esc(p.location)}</span></div><div class="viewer-route-actions">${arrival?button('returnToCollection','Back to collection','back','path-button','aria-haspopup="dialog"'):''}${tracing&&route.length>1?button('path','Flow','branch','path-button','aria-haspopup="dialog"'):''}</div><div class="viewer-zoom">${ib('zoomOut','Zoom out','minus')}<span>${Math.round(zoom*100)}%</span>${ib('zoom','Zoom in','plus')}</div></div>${p.details?.length&&zoom===1&&rotation===0?`<p class="photo-detail-hint">${icon('zoom')} Press and hold a detail in the photo</p>`:''}
${traceCue()}<div class="filmstrip" aria-label="${tracing?'Current path':'Photo filmstrip'}">${tracing?route.map((i,n)=>`<button class="${i===cursor?'current':''}" data-visit="${i}" aria-label="Visit ${esc(byId(steps[i].photo).title)}">${img(byId(steps[i].photo),'loading="lazy"',true)}</button>${n<route.length-1?'<span class="film-connector"></span>':''}`).join(''):list.map(x=>`<button class="${x.id===current?'current':''}" data-open="${x.id}" aria-label="Open ${esc(x.title)}">${img(x,'loading="lazy"',true)}</button>`).join('')}</div></section>${infoOpen?infoPanel(p):''}</div>`;
 const image=document.querySelector('#mainPhoto');image.onload=()=>{const dim=document.querySelector('#imageDimensions');if(dim)dim.textContent=`${image.naturalWidth} × ${image.naturalHeight}`};if(image.complete)image.onload();image.ondblclick=()=>actions.zoom();setupPhotoDetails(image,p);setupPan(document.querySelector('#photoViewport'));const film=document.querySelector('.filmstrip'),active=film?.querySelector('.current');if(film&&active)film.scrollLeft=active.offsetLeft-film.offsetLeft-film.clientWidth/2+active.clientWidth/2;
}
function setupPhotoDetails(image, photo) {
 const details = photo.details?.filter(detail =>
  detail.links.some(id => {
   const anchor = links.find(link => link.id === id);
   return anchor && (anchor.collection?.links ?? [id]).some(choice =>
    links.some(link => link.id === choice && !deleted.has(link.target)));
  })
 ) ?? [];
 if (!details.length || zoom !== 1 || rotation !== 0) return;
 image.classList.add('has-photo-details');
 image.setAttribute('tabindex', '0');
 image.setAttribute('aria-description', 'Press Enter to explore details.');
 let press;
 const clear = () => {
  if (press) clearTimeout(press.timer);
  press = null;
 };
 image.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  clear();
  const rect = image.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  const chosen = details.find(({box: [left, top, width, height]}) =>
   x >= left && y >= top && x <= left + width && y <= top + height
  );
  if (!chosen) return;
  const {clientX, clientY, pointerId} = event;
  image.setPointerCapture(pointerId);
  press = {clientX, clientY, timer:setTimeout(() => {
   if (image.isConnected) openPhotoDetail(photo, chosen, details, {clientX, clientY, pointerId});
   clear();
  }, 420)};
 });
 image.addEventListener('pointermove', event => {
  if (press && Math.hypot(event.clientX-press.clientX,event.clientY-press.clientY) > 12) clear();
 });
 for (const event of ['pointerup','pointercancel','lostpointercapture']) image.addEventListener(event,clear);
 image.addEventListener('contextmenu', event => { if(press) event.preventDefault(); });
 image.addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  openPhotoDetail(photo, details[0], details);
 });
}

function openPhotoDetail(photo, detail, details, initialPointer) {
 const choices = detail.links.map(id => links.find(link => link.id === id)).flatMap(link => {
  if (!link) return [];
  const matches = (link.collection?.links ?? [link.id])
   .map(id => links.find(edge => edge.id === id))
   .filter(edge => edge && !deleted.has(edge.target));
  return matches.length ? [{id: link.id, title: link.collection?.title ?? link.clue, matches}] : [];
 });
 if (!choices.length) return;
 const [left, top, width, height] = detail.box;
 const rect=document.querySelector('#mainPhoto').getBoundingClientRect();
 const fromX=rect.left+(left+width/2)*rect.width;
 const fromY=rect.top+(top+height/2)*rect.height;
 const mobile=window.innerWidth<760 || window.innerHeight<460;
 const cropWidth=Math.min(Math.max(rect.width*width,96),mobile?160:260,window.innerHeight*(mobile?.29:.48)*(photo.width*width)/(photo.height*height));
 const cropHeight=cropWidth*(photo.height*height)/(photo.width*width);
 const margin=24;
 const clamp=(value,min,max)=>Math.min(Math.max(value,min),Math.max(min,max));
 const x=clamp(fromX,cropWidth/2+margin,window.innerWidth-cropWidth/2-margin);
 const y=clamp(fromY,cropHeight/2+64,window.innerHeight-(mobile?Math.max(130,choices.length*72+82):95)-cropHeight/2);
 const side=fromX>window.innerWidth/2?'left':'right';
 const laneWidth=254;
 const laneX=clamp(side==='left'?x-cropWidth/2-laneWidth-34:x+cropWidth/2+34,18,window.innerWidth-laneWidth-18);
 const laneY=clamp(y-choices.length*39,66,window.innerHeight-choices.length*82-65);
 const cropStyle=`--crop-ratio:${photo.width*width}/${photo.height*height};--crop-width:${100/width}%;--crop-left:${-100*left/width}%;--crop-top:${-100*top/height}%;--crop-size:${cropWidth}px;--focus-x:${x}px;--focus-y:${y}px;--from-x:${fromX-x}px;--from-y:${fromY-y}px;--from-scale:${rect.width*width/cropWidth}`;
 const cloudShape = `<svg class="cloud-defs" width="0" height="0" aria-hidden="true">
  <defs>
   <path id="detail-cloud-shape" vector-effect="non-scaling-stroke" d="M41 19C50 19 52 7 67 5C83 2 88 10 99 9C107 8 112 3 125 5C141 7 145 18 153 18C179 17 199 30 197 49C195 69 171 77 149 77C135 77 134 83 117 84C105 86 96 81 87 82C69 87 58 77 49 77C25 77 4 67 3 50C2 32 19 20 41 19Z"/>
   <clipPath id="detail-cloud-clip" clipPathUnits="objectBoundingBox"><use href="#detail-cloud-shape" transform="scale(.005 .011363636)"/></clipPath>
   <linearGradient id="detail-cloud-rim" x1="0" y1="0" x2=".3" y2="1">
    <stop stop-color="white" stop-opacity=".81"/>
    <stop offset=".46" stop-color="white" stop-opacity=".22"/>
    <stop offset="1" stop-color="white" stop-opacity=".39"/>
   </linearGradient>
  </defs>
 </svg>`;
 const directions=choices.map(({id,title,matches},index)=>
  `<button class="detail-direction" type="button" data-detail-direction="${esc(id)}" aria-haspopup="dialog" style="--i:${index}"><svg class="cloud-rim" viewBox="0 0 200 88" preserveAspectRatio="none" aria-hidden="true"><use href="#detail-cloud-shape"/></svg><span class="cloud-copy">${esc(title)}<small>${matches.length+1} photos</small></span><span class="cloud-tail" aria-hidden="true"></span></button>`
 ).join('');
 const selector=details.length>1?`<div class="detail-selector" aria-label="Details in this photo">${details.map((item,index)=>
  `<button class="text-button" type="button" data-detail-index="${index}" aria-pressed="${item===detail}">${esc(item.name)}</button>`
 ).join('')}</div>`:'';
 const sheet=modal(`<div class="detail-focus" data-side="${side}"><div class="detail-top"><h2 id="detail-name">${esc(detail.name)}</h2>${ib('closeModal','Close detail','close')}</div>
  <div class="detail-crop" style="${cropStyle}"><div class="detail-lift">${img(photo,'draggable="false"')}</div></div>
  <div class="detail-directions" style="--lane-x:${laneX}px;--lane-y:${laneY}px">${cloudShape}${directions}</div>${selector}</div>`,'detail-sheet');
 sheet.setAttribute('aria-labelledby','detail-name');
 const closeOnResize=()=>sheet.close();
 window.addEventListener('resize',closeOnResize,{once:true});
 sheet.addEventListener('close',()=>window.removeEventListener('resize',closeOnResize),{once:true});
 const crop=sheet.querySelector('.detail-crop');
 const controller=new AbortController();
 const listener={signal:controller.signal};
 let pointer=initialPointer, hovering=null;
 function move(event){
  if(event.pointerId!==pointer?.pointerId || !sheet.open)return;
  const dx=event.clientX-pointer.clientX,dy=event.clientY-pointer.clientY;
  if(!crop.classList.contains('dragging')&&Math.hypot(dx,dy)<8)return;
  crop.classList.add('dragging');
  sheet.classList.add('dragging-detail');
  crop.style.translate=`${dx}px ${dy}px`;
  hovering?.classList.remove('drop-active');
  hovering=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-detail-direction]');
  if(hovering && sheet.contains(hovering))hovering.classList.add('drop-active');
  else hovering=null;
 }
 const focus = sheet.querySelector('.detail-focus');
 let collection;
 let activeCloud;
 function choose(id){
  const {title, matches} = choices.find(choice => choice.id === id);
  activeCloud = sheet.querySelector(`[data-detail-direction="${id}"]`);
  collection = document.createElement('section');
  collection.className = 'detail-collection';
  collection.innerHTML = collectionMarkup(photo,title,matches);
  focus.hidden = true;
  sheet.append(collection);
  sheet.setAttribute('aria-labelledby','collection-title');
  collection.querySelector('h2').focus();
 }
 function backToDetail(){
  collection.remove();
  collection = null;
  focus.hidden = false;
  sheet.setAttribute('aria-labelledby','detail-name');
  activeCloud.focus();
 }
 sheet.addEventListener('cancel',event=>{
  if (!collection) return;
  event.preventDefault();
  backToDetail();
 },listener);
 function finish(event){
  if(event.pointerId!==pointer?.pointerId || !sheet.open)return;
  const selected=event.type==='pointerup'?hovering?.dataset.detailDirection:null;
  pointer=null;
  hovering?.classList.remove('drop-active');
  hovering=null;
  crop.classList.remove('dragging');
  sheet.classList.remove('dragging-detail');
  crop.style.translate='';
  if(selected)choose(selected);
  if(initialPointer) setTimeout(()=>{initialPointer=null;},0);
 }
 crop.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0)return;
  event.preventDefault();
  pointer={clientX:event.clientX,clientY:event.clientY,pointerId:event.pointerId};
  crop.setPointerCapture(event.pointerId);
 },listener);
 window.addEventListener('pointermove',move,listener);
 window.addEventListener('pointerup',finish,listener);
 window.addEventListener('pointercancel',finish,listener);
 sheet.addEventListener('close',()=>controller.abort(),{once:true});
 sheet.addEventListener('click',event=>{
  if(event.target===sheet && !initialPointer){sheet.close();return;}
  if(event.target.closest('[data-action="backDetail"]')){backToDetail();return;}
  const item=event.target.closest('[data-collection-photo]');
  if(item){
   const id=item.dataset.collectionPhoto;
   sheet.close();
   if(id)follow(id);
   return;
  }
  const direction=event.target.closest('[data-detail-direction]');
  if(direction){choose(direction.dataset.detailDirection);return;}
  const selection=event.target.closest('[data-detail-index]');
  if(selection){
   const next=details[Number(selection.dataset.detailIndex)];
   if(next!==detail){sheet.addEventListener('close',()=>openPhotoDetail(photo,next,details),{once:true});sheet.close();}
  }
 },listener);
}

function setupPan(viewport){let start=null;viewport.onpointerdown=e=>{if(zoom<=1||e.target.closest('button'))return;start={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};viewport.setPointerCapture(e.pointerId);viewport.classList.add('panning')};viewport.onpointermove=e=>{if(!start)return;viewport.scrollLeft=start.left-(e.clientX-start.x);viewport.scrollTop=start.top-(e.clientY-start.y)};viewport.onpointerup=viewport.onpointercancel=()=>{start=null;viewport.classList.remove('panning')};}
function collectionMarkup(source,title,matches,{selected,fromDetail=true}={}){
 const items=[{photo:source,id:''},...matches.map(edge=>({photo:byId(edge.target),id:edge.id}))];
 const perRow=window.innerWidth<550?3:4;
 const rows=Math.ceil(items.length/perRow);
 let index=0;
 const tiles=Array.from({length:rows},(_,rowIndex)=>{
  const rowSize=Math.ceil((items.length-index)/(rows-rowIndex));
  const row=items.slice(index,index+rowSize);
  index+=rowSize;
  return `<div class="collection-row">${row.map(({photo,id})=>{
   const ratio=Math.min(1.36,Math.max(.84,photo.width/photo.height));
   return `<button type="button" data-collection-photo="${esc(id)}" aria-label="${esc(photo.title)}${id?'':', starting photo'}" ${photo.id===selected?'aria-current="true"':''} style="--tile-ratio:${ratio}">${img(photo,'draggable="false"',true)}</button>`;
  }).join('')}</div>`;
 });
 return `<header class="collection-bar">${fromDetail?ib('backDetail','Back to detail','back'):''}
  <h2 id="collection-title" tabindex="-1">${esc(title)} <small>${items.length} photos</small></h2>
  ${ib('closeModal','Close collection','close')}</header>
  <div class="collection-photos" style="--collection-width:${Math.min(650,24+items.length*134)}px">${tiles.join('')}</div>`;
}
function returnToCollection(){
 const arrival=collectionArrival(ancestry(cursor));
 if(!arrival)return;
 const {anchor,source,origin,selected}=arrival;
 const matches=(anchor.collection?.links??[anchor.id])
   .map(id=>links.find(edge=>edge.id===id)).filter(edge=>edge&&!deleted.has(edge.target));
 const dialog=modal(collectionMarkup(source,anchor.collection?.title??anchor.clue,matches,{selected,fromDetail:false}),'detail-collection return-collection');
 dialog.setAttribute('aria-labelledby','collection-title');
 dialog.querySelector('h2').focus();
 dialog.addEventListener('click',event=>{
  const tile=event.target.closest('[data-collection-photo]');
  if(!tile)return;
  const link=matches.find(edge=>edge.id===tile.dataset.collectionPhoto);
  dialog.close();
  if(link)followFrom(origin,link);
  else visit(origin);
 });
}
function showFlow(){
 const route=ancestry(cursor);
 const renderStop=index=>{
  const step=steps[index];
  const photo=byId(step.photo);
  const link=links.find(edge=>edge.id===step.via);
  return `<li><button type="button" class="flow-stop" data-visit="${index}" ${index===cursor?'aria-current="step"':''}>
   ${img(photo,'loading="lazy"',true)}<span><strong>${esc(photo.title)}</strong><small>${index===cursor?'You’re here':esc(link?.clue??'Starting photo')}</small></span>
  </button></li>`;
 };
 const others=steps.map((step,index)=>index).filter(index=>!route.includes(index)&&available(byId(steps[index].photo)));
 const dialog=modal(`<header class="flow-header"><h2 id="flow-title" tabindex="-1">Flow</h2>${ib('closeModal','Close Flow','close')}</header>
  <ol class="flow-route" aria-label="Current path">${route.map(renderStop).join('')}</ol>
  ${others.length?`<details class="flow-others"><summary>Other visited stops <span>${others.length}</span></summary><ol>${others.map(renderStop).join('')}</ol></details>`:''}
  ${button('resetPath','Clear path',null,'text-button flow-clear')}`,'flow-sheet');
 dialog.setAttribute('aria-labelledby','flow-title');
 dialog.querySelector('h2').focus({preventScroll:true});
 const active=dialog.querySelector('[aria-current=step]');
 if(active&&active.getBoundingClientRect().bottom>dialog.getBoundingClientRect().bottom)
  dialog.scrollTop=active.offsetTop-dialog.clientHeight+active.offsetHeight+12;
}
function modal(content,cls=''){const d=document.createElement('dialog');d.className=`sheet ${cls}`;d.innerHTML=content;document.body.append(d);d.addEventListener('close',()=>d.remove());d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});d.showModal();return d}
function modalHead(title,sub=''){return `<div class="sheet-head"><div><h2>${esc(title)}</h2>${sub?`<p>${esc(sub)}</p>`:''}</div>${ib('closeModal','Close','close')}</div>`}
function compare(){const l=links.find(l=>l.id===steps[cursor]?.via);if(!l)return;modal(`${modalHead('Compare',l.clue)}<div class="comparison">${[l.source,l.target].map(id=>{const p=byId(id);return `<figure><button data-inspect="${id}" aria-label="Enlarge ${esc(p.title)}">${img(p)}<span class="enlarge-hint">${icon('zoom')}</span></button><figcaption><strong>${esc(p.title)}</strong><span>${fmt(p.date)}</span></figcaption></figure>`}).join('')}</div>${insight(l)}`,'compare-sheet')}
function inspect(id){const p=byId(id);let scale=1;const d=modal(`${modalHead(p.title,fmt(p.date))}<div class="inspect-viewport" tabindex="0">${img(p,'draggable="false"')}</div><div class="inspect-controls">${button('inspectOut','', 'minus','icon-button','aria-label="Zoom out"')}<span class="inspect-scale">100%</span>${button('inspectIn','', 'plus','icon-button','aria-label="Zoom in"')}${button('inspectFit','Fit',null,'text-button')}</div>`,'inspect-sheet');const vp=d.querySelector('.inspect-viewport'),im=vp.querySelector('img');const update=()=>{im.style.width=scale===1?'100%':`${scale*100}%`;im.style.maxHeight=scale===1?'65dvh':'none';d.querySelector('.inspect-scale').textContent=`${Math.round(scale*100)}%`;vp.classList.toggle('zoomed',scale>1)};d.querySelector('[data-action="inspectIn"]').onclick=e=>{e.stopPropagation();scale=Math.min(4,scale+.5);update()};d.querySelector('[data-action="inspectOut"]').onclick=e=>{e.stopPropagation();scale=Math.max(1,scale-.5);update()};d.querySelector('[data-action="inspectFit"]').onclick=e=>{e.stopPropagation();scale=1;update()};let drag;vp.onpointerdown=e=>{if(scale<=1)return;drag={x:e.clientX,y:e.clientY,l:vp.scrollLeft,t:vp.scrollTop};vp.setPointerCapture(e.pointerId)};vp.onpointermove=e=>{if(drag){vp.scrollLeft=drag.l-e.clientX+drag.x;vp.scrollTop=drag.t-e.clientY+drag.y}};vp.onpointerup=vp.onpointercancel=()=>drag=null;im.ondblclick=()=>{scale=scale===1?2:1;update()}}
function arrivals(){const indices=[cursor,...anotherVisits()];modal(`${modalHead('Another way here','The same photo, reached through different traces.')}<div class="arrival-target">${img(byId(current))}<div><strong>${esc(byId(current).title)}</strong><small>${fmt(byId(current).date)}</small></div></div><div class="arrivals-grid">${indices.map(i=>{const s=steps[i],l=links.find(l=>l.id===s.via);return `<section class="arrival-route ${i===cursor?'current-arrival':''}"><span class="panel-label">${i===cursor?'This arrival':'Earlier arrival'}</span>${l?`<div class="arrival-source">${img(byId(l.source))}<div><strong>${esc(byId(l.source).title)}</strong><small>${fmt(byId(l.source).date)}</small></div></div><p class="arrival-route-clue">${icon('trace')}${esc(l.clue)}</p>`:'<p>Started at this photo.</p>'}<div class="arrival-breadcrumb">${ancestry(i).map(n=>esc(byId(steps[n].photo).title)).join(' <span>›</span> ')}</div>${l?insight(l):''}${button('visitArrival',i===cursor?'Current arrival':'Open this arrival','branch','subtle-button',`data-index="${i}" ${i===cursor?'disabled':''}`)}</section>`}).join('')}</div>`,'arrivals-sheet')}
function showBranchPicker(children){modal(`${modalHead('Choose a branch','Previously explored from this stop.')}<div class="branch-picker">${children.map(i=>{const s=steps[i],l=links.find(l=>l.id===s.via);return `<button data-pick-visit="${i}">${img(byId(s.photo))}<span><strong>${esc(l?.clue||byId(s.photo).title)}</strong><small>${esc(byId(s.photo).title)}</small></span>${icon('forward')}</button>`}).join('')}</div>`,'small-sheet')}
function albumDialog(ids){if(!ids.length){toast('Select a photo first.');return}const d=modal(`${modalHead('Add to album',`${ids.length} ${ids.length===1?'photo':'photos'}`)}<div class="album-picker">${albums.map(a=>`<button data-choose-album="${esc(a.id)}">${icon('albums')}<span>${esc(a.name)}</span>${ids.every(id=>a.ids.includes(id))?icon('check'):icon('plus')}</button>`).join('')}</div>${button('createAlbumFromSelection','New Album','plus','text-button')}`,'small-sheet');d.querySelectorAll('[data-choose-album]').forEach(b=>b.onclick=e=>{e.stopPropagation();const a=albums.find(a=>a.id===b.dataset.chooseAlbum);a.ids=[...new Set([...a.ids,...ids])];save();d.close();render();toast(`Added to ${a.name}`)});d.querySelector('[data-action="createAlbumFromSelection"]').onclick=e=>{e.stopPropagation();d.close();newAlbum(ids)}}
function newAlbum(ids=[]){const d=modal(`${modalHead('New Album')}<form id="newAlbumForm"><label class="form-label" for="albumName">Album name</label><input id="albumName" class="form-input" maxlength="60" placeholder="Untitled Album" required autocomplete="off"><div class="form-actions">${button('closeModal','Cancel',null,'subtle-button')}<button class="primary-button" type="submit">Create Album</button></div></form>`,'small-sheet');d.querySelector('form').onsubmit=e=>{e.preventDefault();const name=d.querySelector('input').value.trim();if(!name)return;const a={id:`album-${Date.now()}`,name,ids:[...ids]};albums.push(a);d.close();section='albums';currentAlbum=a.id;mode='library';render();toast('Album created')};d.querySelector('input').focus()}
function addAlbumPhotos(){const a=albums.find(a=>a.id===currentAlbum);if(!a)return;const d=modal(`${modalHead('Add Photos',a.name)}<div class="add-photo-grid">${photos.filter(available).map(p=>`<label><input type="checkbox" value="${p.id}" ${a.ids.includes(p.id)?'checked':''}>${img(p,'loading="lazy"',true)}</label>`).join('')}</div><div class="form-actions">${button('closeModal','Cancel',null,'subtle-button')}${button('saveAlbumPhotos','Done',null,'primary-button')}</div>`,'album-select-sheet');d.querySelector('[data-action="saveAlbumPhotos"]').onclick=e=>{e.stopPropagation();a.ids=[...d.querySelectorAll('input:checked')].map(i=>i.value);d.close();render();toast('Album updated')}}
function about(){modal(`${modalHead('About this library')}<p>This is a fictional photo archive for the RISD MID project <strong>A Path, Not a Memory</strong>.</p><p>This library contains ${photos.filter(p=>!p.imported).length} generated images from one fictional semester. Dates and known settings are authored. Some photos include traces to other moments in the archive.</p><p>Favorites, albums, archive, deleted photos and exploration paths are saved in this browser. Imported images remain in the current tab and are not uploaded. There is no cloud account or automatic memory resurfacing.</p><div class="about-actions">${button('resetPath','Clear exploration path','branch','subtle-button')}${button('resetLibrary','Reset library',null,'text-button')}</div>`,'small-sheet')}
function confirmReset(all=false){modal(`${modalHead(all?'Reset this library?':'Clear your path?')}<p>${all?'This resets local favorites, albums, archive, and all explored paths to the initial state of this library. Original image files are not deleted.':'All explored branches will be removed from this browser. Photos, favorites and albums stay as they are.'}</p><div class="form-actions">${button('closeModal','Cancel',null,'subtle-button')}${button(all?'confirmResetAll':'confirmResetPath',all?'Reset library':'Clear path',null,'primary-button')}</div>`,'small-sheet')}
function resetPath(){steps=[];cursor=-1;lastVisits={};past=[];future=[];tracing=false;document.querySelectorAll('dialog[open]').forEach(d=>d.close());render();toast('Path cleared')}
function download(){const p=byId(current);const a=document.createElement('a');a.href=p.src;a.download=p.imported?p.fileName:`${p.title.replace(/[^a-z0-9]+/gi,'-').toLowerCase()}.jpg`;a.click();toast('Downloading photo')}
function toggleFavorite(ids=[current]){const remove=ids.every(id=>favorites.has(id));ids.forEach(id=>remove?favorites.delete(id):favorites.add(id));render();toast(remove?'Removed from Favorites':'Added to Favorites')}
function moveToTrash(ids){if(!ids.length)return;ids.forEach(id=>deleted.add(id));selected.clear();if(mode==='viewer'){mode='library';tracing=false;infoOpen=false;}selecting=false;render();toast(`${ids.length} ${ids.length===1?'photo moved':'photos moved'} to Recently Deleted on this browser`,()=>{ids.forEach(id=>deleted.delete(id));render()})}
function archivePhoto(){const id=current,was=archived.has(id);was?archived.delete(id):archived.add(id);if(!was){mode='library';tracing=false;}menu=null;render();toast(was?'Photo unarchived':'Photo archived',()=>{was?archived.add(id):archived.delete(id);render()})}
function restore(ids){ids.forEach(id=>deleted.delete(id));selected.clear();render();toast('Photos restored')}
function menuItem(action,label,ic,checked=false){return `<button role="menuitem" data-action="${action}">${icon(ic)}<span>${label}</span>${checked?icon('check'):''}</button>`}
function renderMenu(){document.querySelector('.popover-menu')?.remove();const m=document.createElement('div');m.className=`popover-menu ${mode==='viewer'?'dark-menu':''}`;m.setAttribute('role','menu');m.setAttribute('aria-label',menu==='filters'?'View options':'Photo actions');
 if(menu==='filters')m.innerHTML=`<div class="menu-label">Sort by</div>${menuItem('sortOld','Oldest first','sort',sortOrder==='oldest')}${menuItem('sortNew','Newest first','sort',sortOrder==='newest')}<hr><div class="menu-label">Show</div>${menuItem('showAll','All photos','library',filter==='all')}${menuItem('showFav','Favorites only','heart',filter==='favorites')}`;
 else m.innerHTML=`${menuItem('addAlbum','Add to Album…','albums')}${menuItem('download','Download','download')}${menuItem('rotate','Rotate Left','rotate')}<hr>${menuItem('newPath','Start a new path','trace')}${steps.some(s=>s.via)?menuItem('path','View exploration path','branch'):''}<hr>${deleted.has(current)?menuItem('restoreCurrent','Restore Photo','restore'):`${menuItem('archivePhoto',archived.has(current)?'Unarchive':'Archive Photo','archive')}${menuItem('trashCurrent','Move to Recently Deleted','trash')}`}`;
 document.body.append(m);const anchor=document.querySelector(`[data-action="${menu==='filters'?'filters':'viewerMore'}"]`),r=anchor?.getBoundingClientRect();m.style.top=`${(r?.bottom||60)+8}px`;m.style.right=`${Math.max(12,innerWidth-(r?.right||innerWidth-20))}px`;m.querySelector('button')?.focus();m.onkeydown=e=>{const buttons=[...m.querySelectorAll('button')],i=buttons.indexOf(document.activeElement);if(e.key==='ArrowDown'){e.preventDefault();buttons[(i+1)%buttons.length].focus()}if(e.key==='ArrowUp'){e.preventDefault();buttons[(i-1+buttons.length)%buttons.length].focus()}if(e.key==='Escape'){menu=null;m.remove();anchor?.focus()}};}
function navigateSection(id,album=null){section=id;currentAlbum=album;mode='library';tracing=false;query='';year='all';filter='all';selected.clear();selecting=false;sideOpen=false;menu=null;render(true);window.scrollTo(0,0)}
function browse(delta){const list=viewerList();if(!list.length)return;const i=list.findIndex(p=>p.id===current);openPhoto(list[(i+delta+list.length)%list.length].id)}
const actions={
 toggleSidebar(){sideOpen=!sideOpen;document.body.classList.toggle('sidebar-collapsed',!sideOpen);render()},
 closeViewer(){mode='library';tracing=false;infoOpen=false;zoom=1;menu=null;render();window.scrollTo(0,libraryScroll)},
 favorite(){toggleFavorite()},info(){infoOpen=!infoOpen;tracing=false;zoom=1;render()},
 zoom(){zoom=zoom>=3?1:zoom+1;render()},zoomOut(){zoom=Math.max(1,zoom-.5);render()},fit(){zoom=1;render()},rotate(){rotation=(rotation-90)%360;menu=null;render()},
 viewerMore(){menu=menu==='viewer'?null:'viewer';render()},filters(){menu=menu==='filters'?null:'filters';render()},
 import(){document.querySelector('#importFiles').click()},select(){selecting=!selecting;if(!selecting)selected.clear();menu=null;render()},
 selectAll(){filtered().forEach(p=>selected.add(p.id));render()},bulkFavorite(){if(selected.size)toggleFavorite([...selected]);else toast('Select a photo first.')},
 addAlbum(){menu=null;albumDialog(mode==='viewer'?[current]:[...selected])},newAlbum(){newAlbum()},addAlbumPhotos,
 start(){startTrace()},newPath(){startTrace(true)},leave(){tracing=false;menu=null;render()},back:traceBack,forward:traceForward,
 prevPhoto(){browse(-1)},nextPhoto(){browse(1)},path:showFlow,returnToCollection,
 compare,arrivals,download,archivePhoto,trashCurrent(){moveToTrash([current])},trashSelected(){moveToTrash([...selected])},restoreCurrent(){restore([current])},restoreSelected(){restore([...selected])},
 sortOld(){sortOrder='oldest';menu=null;render()},sortNew(){sortOrder='newest';menu=null;render()},showAll(){filter='all';menu=null;render()},showFav(){filter='favorites';menu=null;render()},
 about,resetPath(){confirmReset(false)},resetLibrary(){confirmReset(true)},confirmResetPath:resetPath,
 confirmResetAll(){favorites=new Set(defaultFavorites.filter(valid));archived.clear();deleted.clear();albums=structuredClone(seedAlbums);resetPath();navigateSection('library');toast('Library reset')},
 closeModal(e){e.target.closest('dialog')?.close()},visitArrival(e){const i=Number(e.target.closest('button').dataset.index);e.target.closest('dialog').close();visit(i)}
};
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b){if(menu&&!e.target.closest('.popover-menu')){menu=null;document.querySelector('.popover-menu')?.remove()}return}if(b.disabled)return;
 if(b.dataset.section){navigateSection(b.dataset.section);return}if(b.dataset.album){navigateSection('albums',b.dataset.album);return}
 if(b.dataset.place){navigateSection('library');query=b.dataset.place;render();return}
 if(b.dataset.year){year=b.dataset.year;period='months';render();return}
 if(b.dataset.period){period=b.dataset.period;render();return}
 if(b.dataset.select){selecting=true;selected.has(b.dataset.select)?selected.delete(b.dataset.select):selected.add(b.dataset.select);render();return}
 if(b.dataset.open){if(selecting){selected.has(b.dataset.open)?selected.delete(b.dataset.open):selected.add(b.dataset.open);render()}else openPhoto(b.dataset.open);return}
 if(b.dataset.link){follow(b.dataset.link);return}if(b.dataset.visit!==undefined){b.closest('dialog')?.close();if(Number(b.dataset.visit)!==cursor||!tracing)visit(Number(b.dataset.visit));return}
 if(b.dataset.inspect){inspect(b.dataset.inspect);return}if(b.dataset.pickVisit){b.closest('dialog').close();visit(Number(b.dataset.pickVisit));return}
 const action=b.dataset.action;if(action&&actions[action]){if(menu&&!['filters','viewerMore'].includes(action)){menu=null;document.querySelector('.popover-menu')?.remove()}actions[action](e)}
});
document.addEventListener('keydown',e=>{if(document.querySelector('dialog[open]')||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;if(e.key==='Escape'){if(menu){menu=null;document.querySelector('.popover-menu')?.remove()}else if(tracing){actions.leave()}else if(mode==='viewer')actions.closeViewer();else if(selecting)actions.select()}
 if(mode==='viewer'){if(e.key==='ArrowLeft'){e.preventDefault();tracing?traceBack():browse(-1)}if(e.key==='ArrowRight'){e.preventDefault();tracing?traceForward():browse(1)}if(e.key.toLowerCase()==='f')toggleFavorite()}
});
document.querySelector('#importFiles').onchange=e=>{const files=[...e.target.files].filter(f=>f.type.startsWith('image/'));for(const [i,f] of files.entries()){const d=new Date(f.lastModified||Date.now());photos.push({id:`import-${Date.now()}-${i}`,src:URL.createObjectURL(f),title:f.name.replace(/\.[^.]+$/,''),fileName:f.name,alt:f.name,location:'Imported',date:d.toISOString().slice(0,10),imported:true,synthetic:false,core:false});}e.target.value='';navigateSection('recents');toast(`${files.length} photos imported for this tab. Nothing was uploaded.`)};
render();
