/* ============================================================
   DATA — add songs here only. The whole site reads this array.
   (In a React/Vite build, move it to src/data/songs.js.)
   audio/cover paths are PLACEHOLDERS: drop your files at these paths.
   ============================================================ */
function safeUrl(u){u=String(u||'');return /^[A-Za-z0-9._~%\/-]+$/.test(u)&&!u.startsWith('//')&&!u.includes('..')?u:''}
function normSong(s){return{id:String(s.id||'').toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'')||'song',title:String(s.title||'Untitled'),artist:String(s.artist||'Unknown'),category:String(s.category||'Other'),audio:safeUrl(s.audio),cover:safeUrl(s.cover),new:!!s.new}}
const SONGS=(window.SONGS_DATA||[
 {id:"blackbird",title:"Blackbird",artist:"The Beatles",category:"Fingerstyle",audio:"music/blackbird.mp3",cover:"assets/artwork/blackbird.jpg"},
 {id:"hotel-california",title:"Hotel California",artist:"Eagles",category:"Lead",audio:"music/hotel-california.mp3",cover:"assets/artwork/hotel-california.jpg"},
 {id:"tears-in-heaven",title:"Tears in Heaven",artist:"Eric Clapton",category:"Fingerstyle",audio:"music/tears-in-heaven.mp3",cover:""},
 {id:"wonderwall",title:"Wonderwall",artist:"Oasis",category:"Chords",audio:"music/wonderwall.mp3",cover:""},
 {id:"fade-to-black",title:"Fade to Black",artist:"Metallica",category:"Lead",audio:"music/fade-to-black.mp3",cover:""},
 {id:"redemption-song",title:"Redemption Song",artist:"Bob Marley",category:"Chords",audio:"music/redemption-song.mp3",cover:""}
]).map(normSong).map((s,i,a)=>a.findIndex(x=>x.id===s.id)<i?{...s,id:s.id+'-'+i}:s);

/* ---------- helpers ---------- */
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=s=>isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'0:00';
const I={play:'<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',pause:'<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',prev:'<svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>',next:'<svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5l11 7-11 7z"/></svg>',
 loop:'<svg class="o" viewBox="0 0 24 24"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3"/><text x="12" y="15.2" text-anchor="middle" font-size="8" font-weight="700" font-family="Inter,sans-serif">1</text></svg>',
 b15:'<svg class="o" viewBox="0 0 24 24"><path d="M12 4a8 8 0 11-7.7 5.8M4 3.5v6.3h6.3"/><text x="12" y="16" text-anchor="middle" font-size="8" font-weight="700" font-family="Inter,sans-serif">15</text></svg>',
 f15:'<svg class="o" viewBox="0 0 24 24"><path d="M12 4a8 8 0 10 7.7 5.8M20 3.5v6.3h-6.3"/><text x="12" y="16" text-anchor="middle" font-size="8" font-weight="700" font-family="Inter,sans-serif">15</text></svg>',
 vol:'<svg class="o" viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 010 7"/></svg>',
 mute:'<svg class="o" viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/></svg>'};
const FB="url('assets/cover-fallback.svg')",bg=s=>(s.cover?`url('${s.cover}'),`:'')+FB;
const cov=(s,c='')=>`<div class="cov ${c}" ${s.cover?`style="background-image:url('${esc(s.cover)}')"`:''}><svg class="pl" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg><svg class="pa" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg></div>`;
const state={cat:'All',q:'',cur:-1,avail:{},auto:0,skip:0,nf0:1};

/* ---------- audio engine (real <audio> + Web Audio analyser) ---------- */
const au=new Audio();au.preload='metadata';au.volume=1;
let ctx,an,fd,vg,level=0,vol=1;
// iPhone ignores au.volume, so there a gain node does the volume
const FIXVOL=(()=>{const a=new Audio();a.volume=.5;return a.volume!==.5})();
const setVol=v=>{vol=au.volume=+v;if(FIXVOL){vol=+v;initCtx();if(vg)vg.gain.value=vol;if(ctx&&ctx.state==='suspended')ctx.resume()}};
function initCtx(){if(ctx)return;try{ctx=new(window.AudioContext||window.webkitAudioContext)();const src=ctx.createMediaElementSource(au);an=ctx.createAnalyser();an.fftSize=256;an.smoothingTimeConstant=.8;src.connect(an);vg=ctx.createGain();vg.gain.value=FIXVOL?vol:1;an.connect(vg);vg.connect(ctx.destination);fd=new Uint8Array(an.frequencyBinCount)}catch(e){ctx=null}}
function announce(t){const e=$('#sr');e.textContent='';setTimeout(()=>{e.textContent=t},60)}
function playFail(e){if(e&&e.name==='AbortError')return;const m=e&&e.name==='NotAllowedError'?'Tap play to start the audio.':'This recording could not be played.';setMsg(m);announce(m)}
function load(i,play){
 if(i<0||i>=SONGS.length)return;state.cur=i;const s=SONGS[i];if(s.audio)au.src=s.audio;else{au.removeAttribute('src');au.load();state.avail[s.id]=0}
 $('#mini').hidden=false;$('#mcov').style.backgroundImage=bg(s);$('#mt').textContent=s.title;$('#mt').href='#/track/'+s.id;$('#ma').textContent=s.artist+' · '+s.category;$('#mm').hidden=false;document.body.classList.add('has-bar');$('#mmcov').style.backgroundImage=$('#mcov').style.backgroundImage;$('#mmt').textContent=s.title;$('#mma').textContent=s.artist;
 setMsg('');if(state.route==='track'){fillTrack(i);history.replaceState(null,'','#/track/'+s.id)}paint();if(play)toggle(true);
}
function toggle(force){
 if(state.cur<0)return load(0,true);
 if(force===true||(force===undefined&&au.paused)){initCtx();if(ctx&&ctx.state==='suspended')ctx.resume();au.play().catch(playFail);}else au.pause();
}
const step=d=>{if(state.cur<0)return load(0,true);load((state.cur+d+SONGS.length)%SONGS.length,true)};
function setMsg(m){const e=$('#tmsg');if(e)e.textContent=m}
au.addEventListener('ended',()=>{state.auto=1;step(1)});au.addEventListener('playing',()=>{state.auto=0;state.skip=0;state.avail[SONGS[state.cur].id]=1});
au.addEventListener('play',paint);au.addEventListener('pause',paint);
au.addEventListener('loadedmetadata',()=>{state.avail[SONGS[state.cur].id]=1;$('#dur').textContent=fmt(au.duration);paint()});
au.addEventListener('timeupdate',()=>{cardProg();if(au.duration)$('#mmf').style.width=au.currentTime/au.duration*100+'%';$('#cur').textContent=fmt(au.currentTime);if(au.duration){const v=au.currentTime/au.duration*1000;$('#seek').value=v;$('#seek').style.setProperty('--p',v/10+'%')}});
au.addEventListener('error',()=>{if(state.cur<0||!au.getAttribute('src'))return;const s=SONGS[state.cur],c=au.error&&au.error.code,
 m=c===2?'Network problem while loading this recording.':c===3?'This recording could not be decoded.':'Audio file not found or unsupported: '+s.audio;
 state.avail[s.id]=0;setMsg(m);announce(m);paint();renderList();if(state.auto&&state.skip++<SONGS.length)setTimeout(()=>step(1),600)});
$('#seek').addEventListener('input',e=>{if(au.duration)au.currentTime=e.target.value/1000*au.duration;e.target.style.setProperty('--p',e.target.value/10+'%')});
function paintVol(){const z=au.muted||vol===0;$('#mute').innerHTML=z?I.mute:I.vol;$('#mute').setAttribute('aria-label',z?'Unmute':'Mute');$('#vol').value=au.muted?0:vol;$('#vol').style.setProperty('--p',(au.muted?0:vol*100)+'%');$('#mmvol').innerHTML=z?I.mute:I.vol;$('#vf').style.height=(au.muted?0:vol*100)+'%'}
$('#vol').addEventListener('input',e=>{au.muted=false;setVol(e.target.value);paintVol()});$('#mute').addEventListener('click',()=>{au.muted=!au.muted;paintVol()});
const ctlHTML=()=>`<button class="ib ${au.loop?'on':''}" data-a="loop" aria-label="Repeat this track" aria-pressed="${au.loop}">${I.loop}</button><button class="ib" data-a="b15" aria-label="Back 15 seconds">${I.b15}</button><button class="ib" data-a="prev" aria-label="Previous track">${I.prev}</button><button class="ib main" data-a="pp" aria-label="${au.paused?'Play':'Pause'}">${au.paused?I.play:I.pause}</button><button class="ib" data-a="next" aria-label="Next track">${I.next}</button><button class="ib" data-a="f15" aria-label="Forward 15 seconds">${I.f15}</button><button class="ib sp" data-a="speed" aria-label="Playback speed">${au.playbackRate}x</button>`;
const SPEEDS=[1,1.25,1.5,.75],seekBy=d=>{if(au.duration)au.currentTime=Math.max(0,Math.min(au.duration,au.currentTime+d))};
function act(a){if(a==='pp')toggle();else if(a==='prev')step(-1);else if(a==='next')step(1);else if(a==='loop'){au.loop=!au.loop;paint()}else if(a==='b15')seekBy(-15);else if(a==='f15')seekBy(15);else if(a==='speed'){au.defaultPlaybackRate=au.playbackRate=SPEEDS[(SPEEDS.indexOf(au.playbackRate)+1)%SPEEDS.length];paint()}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;act(a)});
document.addEventListener('keydown',e=>{if(e.code==='Space'&&!/INPUT|BUTTON|A|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();toggle()}});
function paint(){wakeWaves();
 $('#mctl').innerHTML=ctlHTML();$('#mmpp').innerHTML=au.paused?I.play:I.pause;$('#mmpp').setAttribute('aria-label',au.paused?'Play':'Pause');$('#mmloop').innerHTML=I.loop;$('#mmloop').classList.toggle('on',au.loop);$('#mmloop').setAttribute('aria-pressed',String(au.loop));const t=$('#tctl');
 if(t&&state.route==='track'){t.innerHTML=ctlHTML()}
 paintCards();document.querySelectorAll('.song').forEach(el=>{const p=+el.dataset.i===state.cur;el.classList.toggle('playing',p);el.classList.toggle('live',p&&!au.paused)});
 if('mediaSession'in navigator&&state.cur>=0){const s=SONGS[state.cur];navigator.mediaSession.metadata=new MediaMetadata({title:s.title,artist:s.artist});navigator.mediaSession.setActionHandler('previoustrack',()=>step(-1));navigator.mediaSession.setActionHandler('nexttrack',()=>step(1))}
}

/* ---------- archive ---------- */
function renderChips(){const cats=['All',...new Set(SONGS.map(s=>s.category))];$('#chips').innerHTML=cats.map(c=>`<button class="chip" aria-pressed="${c===state.cat}" data-c="${esc(c)}">${esc(c)}</button>`).join(' ');$('#chips').style.cssText='display:flex;gap:8px;flex-wrap:wrap'}
$('#chips').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(b){state.cat=b.dataset.c;renderChips();renderList()}});
$('#q').addEventListener('input',e=>{state.q=e.target.value.toLowerCase();renderList()});
const rowHTML=(s,i,p)=>{const a=state.avail[s.id];return `<li class="rv" data-id="${p}${esc(s.id)}"><button class="song ${i===state.cur?'playing':''}${s.new?' hit':''}" data-i="${i}" data-id="${esc(s.id)}">${cov(s,'s')}<span class="mono">${String(i+1).padStart(2,'0')}</span><span><span class="eq" aria-hidden="true"><i></i><i></i><i></i></span><span class="t">${esc(s.title)}</span>${s.new?'<span class="hit-b">NEW HIT</span>':''}<br><span class="a">${esc(s.artist)}</span></span><span class="mono cat">${esc(s.category)}</span><span class="mono av ${a===0?'no':a===1?'ok':'pend'}"><span class="dot"></span>${a===0?'No audio':a===1?'Audio':a===2?'Unverified':'Checking'}</span></button></li>`};
function renderTrackList(){$('#tlist').innerHTML=SONGS.map((s,i)=>i===state.cur?'':rowHTML(s,i,'t:')).join('');observeRows()}
function renderList(){
 const v=SONGS.map((s,i)=>[s,i]).filter(([s])=>(state.cat==='All'||s.category===state.cat)&&(s.title+' '+s.artist).toLowerCase().includes(state.q));
 $('#count').textContent=String(v.length).padStart(2,'0')+' / '+String(SONGS.length).padStart(2,'0')+' ENTRIES';
 $('#list').innerHTML=v.length?v.map(([s,i])=>rowHTML(s,i,'')).join(''):'<li class="empty">NO MATCHES.</li>';
 paint();observeRows();
}
document.querySelectorAll('.rl').forEach(l=>l.addEventListener('click',e=>{const b=e.target.closest('.song');if(!b)return;const i=+b.dataset.i;if(i!==state.cur)load(i,true);else toggle()}));
/* ---------- audio availability: HEAD requests, 4 at a time, 6 s timeout (state: undefined=checking, 1=ok, 0=missing, 2=unverified) ---------- */
function viaAudio(u){return new Promise(r=>{const p=new Audio();p.preload='metadata';const t=setTimeout(()=>r(2),6000);p.onloadedmetadata=()=>{clearTimeout(t);r(1)};p.onerror=()=>{clearTimeout(t);r(0)};p.src=u})}
async function probe(s){if(!s.audio){state.avail[s.id]=0;return}const ac=new AbortController(),t=setTimeout(()=>ac.abort(),6000);
 try{const r=await fetch(s.audio,{method:'HEAD',signal:ac.signal});state.avail[s.id]=r.ok?1:0}catch(e){state.avail[s.id]=e.name==='AbortError'?2:await viaAudio(s.audio)}finally{clearTimeout(t)}}
const rlSoon=()=>{clearTimeout(rlSoon.t);rlSoon.t=setTimeout(renderList,100)};
(async()=>{const q=[...SONGS];await Promise.all(Array.from({length:4},async()=>{for(let s;(s=q.shift());){await probe(s);rlSoon()}}))})();

/* ---------- router ---------- */
function fillTrack(i){const s=SONGS[i];$('#tcov').style.backgroundImage=bg(s);$('#tcov').textContent='';$('#tmeta').textContent=s.category+' arrangement';$('#ttitle').textContent=s.title;$('#tartist').textContent=s.artist;document.title=s.title+' — STRING THEORY';renderTrackList()}
function markNav(n){document.querySelectorAll('[data-nav]').forEach(a=>a.toggleAttribute('aria-current',a.dataset.nav===n))}
function spy(){if(state.route!=='home')return;const past=id=>document.getElementById(id).getBoundingClientRect().top<innerHeight*.5;markNav(past('about')?'about':past('archive')?'archive':'home')}
addEventListener('scroll',spy,{passive:true});
function route(){
 const h=location.hash.replace(/^#\/?/,''),[p,id]=h.split('/');state.route=p==='track'&&SONGS.find(s=>s.id===id)?'track':'home';state.tgt=p==='archive'||p==='about'?p:null;
 document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id===state.route));
 markNav(state.tgt||(state.route==='track'?'archive':'home'));
 if(state.route==='track'){const i=SONGS.findIndex(x=>x.id===id);if(i!==state.cur)load(i,false);else fillTrack(i);setMsg(state.avail[SONGS[i].id]===0?'Audio file not found: '+SONGS[i].audio:'')}
 paint();state.tgt?document.getElementById(state.tgt).scrollIntoView():window.scrollTo(0,0);document.title=(state.route==='track'?SONGS[state.cur].title+' — ':'')+'STRING THEORY';
 if(state.route==='track'&&!state.nf0)$('#ttitle').focus({preventScroll:true});state.nf0=0;gl&&gl.visible(state.route==='home');
}
window.addEventListener('hashchange',route);

/* ---------- sound graph: real analyser data -> thin rounded white bars ---------- */
const waves=[...document.querySelectorAll('canvas.wave')];
var wd=0,waveOn=0,silent=0,ls=0,tu=-1e4,lc=0;au.addEventListener('timeupdate',()=>{if(au.currentTime!==lc){lc=au.currentTime;tu=performance.now();wakeWaves()}});function wakeWaves(){wd=40;if(!waveOn){waveOn=1;requestAnimationFrame(drawWaves)}}addEventListener('resize',wakeWaves);document.addEventListener('visibilitychange',wakeWaves);
function drawWaves(){
 const live=!au.paused||performance.now()-tu<600;let s=0;
 if(live&&an){an.getByteFrequencyData(fd);for(let i=0;i<fd.length;i++)s+=fd[i];level+=((s/fd.length/255)-level)*.15}else level*=.95;
 // some phones give the page no sound data: after about half a second of nothing, move the bars anyway
 silent=live&&(!s||s===ls)?silent+1:0;ls=s;const fake=silent>20,t=performance.now()/1000;
 for(const c of waves){if(!c.offsetParent)continue;const d=devicePixelRatio||1,w=c.clientWidth*d,h=c.clientHeight*d;if(c.width!==w||c.height!==h){c.width=w;c.height=h}
  const g=c.getContext('2d'),sm=c.classList.contains('mini'),gap=(sm?6:10)*d,lw=(sm?2.5:4)*d,n=Math.max(4,Math.floor((w-lw)/gap)+1),H=c._h=c._h||[];
  g.clearRect(0,0,w,h);g.lineCap='round';g.lineWidth=lw;g.strokeStyle='#F5F5F0';g.beginPath();
  for(let i=0;i<n;i++){let v;
   if(fake)v=.2+.6*Math.abs(Math.sin(t*5+i*1.7)*Math.sin(t*2.3+i*.6));
   else if(live&&an)v=Math.pow(fd[Math.floor(((i*37)%n)/n*fd.length*.7)]/255,1.2);   /* scattered bins so bars look irregular, like the reference */
   else v=.1+.22*Math.abs(Math.sin(i*1.7)*Math.cos(i*.6));
   H[i]=(H[i]||0)+(v-(H[i]||0))*.35;const x=lw/2+i*gap,bh=Math.max(lw,H[i]*(h-lw));g.moveTo(x,h/2-bh/2);g.lineTo(x,h/2+bh/2)}
  g.stroke()}
if(live||level>.002||wd>0){wd--;requestAnimationFrame(drawWaves)}else waveOn=0}

/* ---------- scroll reveal for list rows ---------- */
const shown=new Set(),io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){const el=e.target;el.style.transitionDelay=(+el.dataset.k*70)+'ms';el.classList.add('in');shown.add(el.dataset.id);io.unobserve(el)}}),{threshold:.12});
function observeRows(){document.querySelectorAll('.rl li[data-id]').forEach((el,k)=>{el.dataset.k=k%6;if(shown.has(el.dataset.id))el.classList.add('in','now');else io.observe(el)})}

/* ---------- card stack: horizontal scroller, newest song on the left ---------- */
const stack=$('#stack'),YS=[15,32,8,22,44],RS=[-3,2,-2,3,-2];
stack.innerHTML=[...SONGS].reverse().map(s=>{const i=SONGS.indexOf(s);return `<div class="c" data-i="${i}" style="--k:${i};--y:${YS[i%5]}px;--r:${RS[i%5]}deg;--dl:${Math.min(i,8)*.12}s;z-index:${i+1}"><div class="ph" style="background-image:${esc(bg(s))}"></div><div class="bar"><div class="pr"><i></i></div><button class="pb" data-card="${i}" aria-label="Play ${esc(s.title)}">${I.play}</button><div class="ct"><b>${esc(s.title)}</b><span>${esc(s.artist)}</span></div></div></div>`}).join('');
stack.scrollLeft=stack.scrollWidth;
// every time the cards come back into view: glide from the rightmost card to the middle one. Any touch stops it.
if(!matchMedia('(prefers-reduced-motion:reduce)').matches){let stop=false,armed=true,timer,frame;['pointerdown','touchstart','wheel','keydown'].forEach(n=>stack.addEventListener(n,()=>{stop=true},{passive:true}));
 new IntersectionObserver(es=>{const e=es[es.length-1];
  if(!e.isIntersecting){armed=true;clearTimeout(timer);cancelAnimationFrame(frame);return}
  if(!armed||e.intersectionRatio<.6)return;armed=false;stop=false;const max=stack.scrollWidth-stack.clientWidth;stack.scrollLeft=max;
  timer=setTimeout(()=>{let t0;frame=requestAnimationFrame(function step(t){if(stop)return;t0=t0||t;const k=Math.min(1,(t-t0)/1500);stack.scrollLeft=max-max/2*(k<.5?4*k*k*k:1-Math.pow(2-2*k,3)/2);if(k<1)frame=requestAnimationFrame(step)})},400)},{threshold:[0,.6]}).observe(stack)}
function cardProg(){document.querySelectorAll('.c').forEach(c=>{c.querySelector('.pr i').style.width=(+c.dataset.i===state.cur&&au.duration?au.currentTime/au.duration*100:0)+'%'})}
function paintCards(){document.querySelectorAll('.pb').forEach(b=>{const on=+b.dataset.card===state.cur&&!au.paused;b.innerHTML=on?I.pause:I.play});cardProg()}
stack.addEventListener('click',e=>{const b=e.target.closest('[data-card]');if(!b)return;const i=+b.dataset.card;i===state.cur?toggle():load(i,true)});
/* mouse drag-to-scroll with inertia (touch and trackpad use native scrolling) */
let ds=null,vx=0,raf=0,moved=false;
stack.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.button)return;cancelAnimationFrame(raf);ds={x:e.clientX,l:stack.scrollLeft,lx:e.clientX,id:e.pointerId};moved=false;vx=0});
stack.addEventListener('pointermove',e=>{if(!ds)return;const dx=e.clientX-ds.x;if(!moved&&Math.abs(dx)>5){moved=true;stack.setPointerCapture(ds.id);stack.classList.add('grab')}if(moved){stack.scrollLeft=ds.l-dx;vx=ds.lx-e.clientX;ds.lx=e.clientX}});
const endDrag=()=>{if(!ds)return;ds=null;stack.classList.remove('grab');if(moved)(function g(){stack.scrollLeft+=vx;vx*=.93;if(Math.abs(vx)>.3)raf=requestAnimationFrame(g)})()};
stack.addEventListener('pointerup',endDrag);stack.addEventListener('pointercancel',endDrag);
stack.addEventListener('click',e=>{if(moved){e.stopPropagation();e.preventDefault();moved=false}},true);
new IntersectionObserver((es,o)=>{if(es[0].isIntersecting){stack.classList.add('out');setTimeout(()=>stack.classList.add('done'),Math.min(SONGS.length-1,8)*120+1100);o.disconnect()}},{threshold:.3}).observe(stack);

/* ---------- Three.js (lazy): 3D acoustic guitar in the hero + depth gallery in About ---------- */
const gl={v:true,visible(v){gl.v=v;if(v&&gl.wake)gl.wake()}},RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const seen=(el,f)=>new IntersectionObserver(es=>f(es[0].isIntersecting)).observe(el);
function mkRenderer(T,cv){try{const r=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:true,powerPreference:'high-performance'});r.setPixelRatio(Math.min(devicePixelRatio,matchMedia('(pointer:coarse)').matches?1.25:1.75));r.outputEncoding=T.sRGBEncoding;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=.95;return r}catch(e){cv.style.display='none';return null}}

let sctx;const bufs={};
function noteBuf(f){sctx=sctx||new(window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});let b=bufs[f];
 if(!b){const sr=sctx.sampleRate,N=Math.round(sr/f),len=Math.floor(sr*2.2),d=new Float32Array(len);for(let i=0;i<N;i++)d[i]=Math.random()*2-1;for(let i=N;i<len;i++)d[i]=.498*(d[i-N]+(d[i-N-1]||0));b=sctx.createBuffer(1,len,sr);b.copyToChannel(d,0);bufs[f]=b}return b}
function pluck(f){try{const b=noteBuf(f);if(sctx.state==='suspended')sctx.resume();
 const o=sctx.createBufferSource(),g=sctx.createGain();o.buffer=b;g.gain.value=.55;o.connect(g);g.connect(sctx.destination);o.start()}catch(e){}}
const NOTES=[['C',261.63],['D',293.66],['E',329.63],['F',349.23],['G',392],['A',440],['B',493.88],['C',523.25]];let ni=0;
// build all notes behind the loading screen, so the first tap has nothing to compute
try{NOTES.forEach(([,f])=>noteBuf(f))}catch(e){}
function unlock(){try{if(sctx&&sctx.state!=='running')sctx.resume();const s=sctx.createBufferSource();s.buffer=sctx.createBuffer(1,1,sctx.sampleRate);s.connect(sctx.destination);s.start()}catch(e){}}
function showNote(n){const e=$('#note');e.textContent=n;e.classList.remove('show');void e.offsetWidth;e.classList.add('show');const h=$('#hint');if(h)h.style.visibility='hidden'}
let gp=0;function tapNote(){const [n,f]=NOTES[ni++%8];pluck(f);gp=1;showNote(n);if(gl.wake)gl.wake()}
function initGuitar(T){
 try{NOTES.forEach(n=>noteBuf(n[1]));['touchend','pointerup'].forEach(t=>document.addEventListener(t,()=>{if(sctx.state==='suspended')sctx.resume()},{passive:true}))}catch(e){}
 const cv=$('#gl'),r=mkRenderer(T,cv);if(!r)return;
 const sc=new T.Scene(),cam=new T.PerspectiveCamera(32,1,.1,50),G=new T.Group(),P=new T.Group();P.position.y=-.75;G.add(P);sc.add(G);
 sc.add(new T.AmbientLight(0xffffff,.35));const key=new T.DirectionalLight(0xffe2b8,1.5);key.position.set(3,4,5);sc.add(key);
 const rim=new T.PointLight(0xD9FF00,2.5,14);rim.position.set(-3,1,-1.5);sc.add(rim);const fill=new T.PointLight(0xffffff,.8,14);fill.position.set(2,-2,4);sc.add(fill);
 const W=(c,ro=.5,cc=0)=>new T.MeshPhysicalMaterial({color:c,roughness:ro,metalness:0,clearcoat:cc,clearcoatRoughness:.2});
 const M=(g,m,x,y,z)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);P.add(o);return o};
 // body outline (figure-8 dreadnought-ish), extruded for sides + back
 const sh=new T.Shape();sh.moveTo(0,-.7);
 [[.3,-.7,.55,-.55,.55,-.3],[.55,-.1,.36,-.05,.33,.05],[.3,.2,.45,.2,.42,.38],[.4,.55,.2,.62,0,.62],[-.2,.62,-.4,.55,-.42,.38],[-.45,.2,-.3,.2,-.33,.05],[-.36,-.05,-.55,-.1,-.55,-.3],[-.55,-.55,-.3,-.7,0,-.7]].forEach(c=>sh.bezierCurveTo(...c));
 const bg=new T.ExtrudeGeometry(sh,{depth:.3,bevelEnabled:true,bevelThickness:.03,bevelSize:.03,bevelSegments:5,curveSegments:48});bg.translate(0,0,-.15);
 M(bg,W(0x6b3416,.4,.5),0,0,0);
 const hole=new T.Path();hole.absarc(0,.2,.13,0,Math.PI*2,true);sh.holes.push(hole);
 M(new T.ShapeGeometry(sh,48),W(0xc4823a,.4,.7),0,0,.182);                                  // spruce top
 M(new T.CircleGeometry(.13,48),new T.MeshBasicMaterial({color:0x050403}),0,.2,.17);        // dark inside
 M(new T.RingGeometry(.135,.16,64),new T.MeshBasicMaterial({color:0x1a0f08}),0,.2,.184);     // rosette
 M(new T.RingGeometry(.17,.178,64),new T.MeshBasicMaterial({color:0xefe3c8}),0,.2,.184);
 M(new T.BoxGeometry(.3,.07,.03),W(0x2a1608,.35,.4),0,-.4,.2);                               // bridge
 M(new T.BoxGeometry(.22,.012,.02),W(0xefe8d8,.3),0,-.368,.222);                            // saddle
 M(new T.BoxGeometry(.11,1.3,.07),W(0x9a6a3a,.5,.3),0,1.1,.12);                              // neck
 M(new T.BoxGeometry(.13,1.39,.02),W(0x1b1009,.35,.5),0,1.055,.195);                         // fretboard
 const metal=new T.MeshStandardMaterial({color:0xd0d0d0,metalness:1,roughness:.25}),dot=new T.MeshBasicMaterial({color:0xefe3c8});
 for(let n=1;n<=19;n++){const y=1.75-2.04*(1-Math.pow(2,-n/12));M(new T.BoxGeometry(.135,.008,.012),metal,0,y,.207);if([3,5,7,9,15,17].includes(n))M(new T.CircleGeometry(.011,16),dot,0,1.75-2.04*(1-Math.pow(2,-(n-.5)/12)),.2055)}
 M(new T.BoxGeometry(.12,.015,.025),W(0xefe8d8,.3),0,1.75,.2);                               // nut
 M(new T.BoxGeometry(.18,.45,.05),W(0x2a1608,.3,.7),0,1.975,.12);                            // headstock
 for(let k=0;k<6;k++){const side=k<3?-1:1,y=1.86+(k%3)*.12;M(new T.CylinderGeometry(.008,.008,.07,12).rotateX(Math.PI/2),metal,side*.05,y,.16);M(new T.BoxGeometry(.05,.03,.012),metal,side*.115,y,.12)}
 // strings (real vibration driven by audio level)
 const strs=[];for(let k=0;k<6;k++){const wound=k<3,p0=new T.Vector3((k-2.5)*.04,-.37,.222),p1=new T.Vector3((k-2.5)*.019,1.75,.222),d=p1.clone().sub(p0),rad=.0038-k*.00042;
  const m=M(new T.CylinderGeometry(rad,rad,d.length(),6),new T.MeshStandardMaterial({color:wound?0xb08d57:0xe8e8e8,metalness:.9,roughness:.3}),0,0,0);
  m.position.copy(p0).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());strs.push([m,m.position.z])}
 const ray=new T.Raycaster(),pt=new T.Vector2(),hit=e=>{const q=cv.getBoundingClientRect();pt.set((e.clientX-q.left)/q.width*2-1,-((e.clientY-q.top)/q.height)*2+1);ray.setFromCamera(pt,cam);return ray.intersectObject(G,true).length>0};
 cv.addEventListener('pointerdown',e=>{if(hit(e))tapNote()});cv.addEventListener('pointermove',e=>{cv.style.cursor=hit(e)?'pointer':''});
 let mx=0,my=0,tz=0,drawn=false,hv=true;addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5});seen($('.hero'),v=>{hv=v;if(v&&gl.wake)gl.wake()});
 let got=0;const tiltHint=()=>{const t=$('#tl');if(t)t.hidden=false},DO=window.DeviceOrientationEvent,coarse=matchMedia('(pointer:coarse)').matches,onO=e=>{if(e.gamma==null)return;if(!got){got=1;tiltHint()}mx=Math.max(-.7,Math.min(.7,e.gamma/40));my=Math.max(-.7,Math.min(.7,(e.beta-50)/40))};
 if(coarse){if(DO)addEventListener('deviceorientation',onO);
  // some browsers send no orientation data: read gravity from the motion sensor instead
  let hinted=0;addEventListener('devicemotion',e=>{const g=e.accelerationIncludingGravity;if(got||!g||g.x==null||g.y==null)return;if(!hinted){hinted=1;tiltHint()}mx=Math.max(-.7,Math.min(.7,-g.x/6.5));my=Math.max(-.7,Math.min(.7,(Math.atan2(g.y,g.z)*57.3-50)/40))})}
 function size(){const w=cv.clientWidth,h=cv.clientHeight,wide=w/h>1.1;r.setSize(w,h,false);cam.aspect=w/h;const sh=innerHeight<700;cam.position.set(0,0,wide?7:(sh?15:12));G.position.set(wide?1.9:0,wide?0:(sh?1.6:1.1),0);cam.updateProjectionMatrix();drawn=false}
 addEventListener('resize',()=>{size();wake()});size();
 let on=0,lt=0,fs=16,slow=0,pr=r.getPixelRatio();function wake(){if(!on){on=1;requestAnimationFrame(loop)}}gl.wake=wake;document.addEventListener('visibilitychange',wake);
 function loop(t){on=0;if(!gl.v||!hv||document.hidden)return;if(RM&&drawn&&gp<.01)return;drawn=true;
  const nw=performance.now(),dt=nw-lt;lt=nw;if(dt<200){fs=fs*.9+dt*.1;if(fs>28&&pr>1&&++slow>30){pr=Math.max(1,pr-.25);r.setPixelRatio(pr);size();slow=0}}
  t/=1000;
  const k=coarse?1:0;tz+=((k*mx*.55)-tz)*.1;
  G.rotation.y+=(( -.55+mx*(k?1.8:.9)+Math.sin(t*.4)*.25)-G.rotation.y)*(k?.1:.06);G.rotation.x+=((my*(k?.6:.4))-G.rotation.x)*(k?.1:.06);G.rotation.z=-.38+tz+Math.sin(t*.5)*.03;
  gp*=.9;G.scale.setScalar(1+level*.06+gp*.04);rim.intensity=2.5+level*12+gp*8;key.intensity=1.5+level*1.0;
  r.render(sc,cam);if(!RM||gp>.01)wake()}size();r.render(sc,cam);wake();
}

const ABOUT_DEFAULT=['about/1.jpg','about/2.jpg','about/3.jpg','about/4.jpg','about/5.jpg','about/6.jpg','about/7.jpg','about/8.jpg'];
function initGallery(T){
 const cv=$('#gal'),r=mkRenderer(T,cv);if(!r)return;r.setClearColor(0,0);r.toneMapping=T.NoToneMapping;const NARROW=innerWidth<=820,SC=NARROW?.62:1;
 const sc=new T.Scene(),cam=new T.PerspectiveCamera(55,1,.1,100),N=10,RANGE=40,ld=new T.TextureLoader();ld.setCrossOrigin('anonymous');
 const pl=[];for(let i=0;i<N;i++){const PH=window.ABOUT_PHOTOS&&window.ABOUT_PHOTOS.length?window.ABOUT_PHOTOS:ABOUT_DEFAULT,tx=ld.load(PH[i%PH.length],t=>{const a=t.image.width/t.image.height;let W=2.8*a,H=2.8;if(W>3.8){W=3.8;H=W/a}p.scale.set(W*SC,H*SC,1)},undefined,()=>{p.visible=false});tx.encoding=T.sRGBEncoding;
  const p=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:tx,transparent:true,opacity:0}));
  p.scale.set(2.1*SC,2.8*SC,1);p.material.color.setScalar(NARROW?1.3:1);p.userData={n:RANGE/N*i,x:cv.clientWidth/cv.clientHeight>1.1?Math.abs(Math.sin(i*2.618))*(1+i%3)*1.7+2.7:Math.sin(i*2.618)*(1+i%3)*.6,y:Math.cos(i*1.618+1)*(1+(i%4)*.5)*1.1};sc.add(p);pl.push(p)}
 let v=0,ly=scrollY,vis=false,mx=0,my=0,last=0,drawn=false;seen(cv,x=>{vis=x;if(x)wake()});addEventListener('pointermove',e=>{mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5});
 function size(){r.setSize(cv.clientWidth,cv.clientHeight,false);cam.aspect=cv.clientWidth/cv.clientHeight;cam.updateProjectionMatrix();drawn=false}addEventListener('resize',()=>{size();wake()});size();
 let on=0;function wake(){if(!on){on=1;ly=scrollY;requestAnimationFrame(loop)}}document.addEventListener('visibilitychange',wake);
 function loop(t){on=0;const dt=Math.min((t-last)/1000,.05);last=t;if(!vis||document.hidden||(RM&&drawn))return;drawn=true;
  v+=(scrollY-ly)*.02;ly=scrollY;v*=.92;const sp=(RM?0:1.2+v)*dt;
  pl.forEach(p=>{const u=p.userData;u.n=((u.n-sp)%RANGE+RANGE)%RANGE;const k=u.n/RANGE;p.position.set(u.x,u.y,-u.n-1);p.material.opacity=Math.max(0,Math.min(1,k/.08,(1-k)/.15))});
  cam.position.x+=(mx*1.4-cam.position.x)*.05;cam.position.y+=(-my*1-cam.position.y)*.05;r.render(sc,cam);if(!RM)wake()}wake();
}

const T0=performance.now();// phones only allow sound and motion after a tap, so ask for both on the loading screen
function showEnter(l){l.style.animation='none';const b=document.createElement('button');b.id='enter';b.type='button';b.textContent='Tap to enter';l.querySelector('p').replaceWith(b);
 b.addEventListener('click',()=>{const D=window.DeviceOrientationEvent;if(D&&D.requestPermission)D.requestPermission().catch(()=>{});unlock();l.classList.add('out');setTimeout(()=>l.remove(),700)});b.focus({preventScroll:true})}
function hideLoader(){const l=$('#loader');if(!l||l.dataset.h)return;if(matchMedia('(pointer:coarse)').matches){l.dataset.h=1;showEnter(l);return}l.dataset.h=1;setTimeout(()=>{l.classList.add('out');setTimeout(()=>l.remove(),700)},Math.max(0,1600-(performance.now()-T0)))}setTimeout(hideLoader,Math.max(0,6500-performance.now())); // never hold visitors past about 6.5s, even if the guitar is late
function lazyGallery(T){const el=$('#about');if(!('IntersectionObserver' in window)){initGallery(T);return}new IntersectionObserver((es,o)=>{if(es[0].isIntersecting){o.disconnect();initGallery(T)}},{rootMargin:'900px 0px'}).observe(el)}
function loadThree(){const s=document.createElement('script');s.src='vendor/three-0.128.0.min.js';s.onload=()=>{try{initGuitar(THREE);lazyGallery(THREE)}finally{requestAnimationFrame(()=>requestAnimationFrame(hideLoader))}};s.onerror=()=>{$('#gl').style.display='none';$('#gal').style.display='none';hideLoader()};document.head.appendChild(s)}
setTimeout(loadThree); // start right away so the guitar is ready behind the loading screen

new IntersectionObserver((es,o)=>{if(es[0].isIntersecting){$('#sign').classList.add('in');o.disconnect()}},{threshold:.6}).observe($('#sign'));
const goTrack=()=>{if(state.cur>=0)location.hash='#/track/'+SONGS[state.cur].id};
$('#mm').addEventListener('click',e=>{if(!e.target.closest('button,.vp'))goTrack()});$('#mini').addEventListener('click',e=>{if(!e.target.closest('button,input,a'))goTrack()});
document.addEventListener('click',e=>{const v=e.target.closest('[data-m=vol]');if(v)$('#vp').hidden=!$('#vp').hidden;else if(!e.target.closest('.vp'))$('#vp').hidden=true;$('#mmvol').setAttribute('aria-expanded',String(!$('#vp').hidden))});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#vp').hidden){$('#vp').hidden=true;$('#mmvol').setAttribute('aria-expanded','false');$('#mmvol').focus()}});
$('#kb').addEventListener('click',tapNote);
const vt=$('#vt'),vp=$('#vp'),setV=e=>{const q=vt.getBoundingClientRect();au.muted=false;setVol(Math.max(0,Math.min(1,1-(e.clientY-q.top)/q.height)));paintVol()};
// the whole pill is draggable, not only the thin line
vp.addEventListener('pointerdown',e=>{e.preventDefault();vp.setPointerCapture(e.pointerId);setV(e);vp.onpointermove=setV});vp.addEventListener('pointerup',()=>{vp.onpointermove=null});vp.addEventListener('pointercancel',()=>{vp.onpointermove=null});
paintVol();renderChips();renderList();route();wakeWaves();
