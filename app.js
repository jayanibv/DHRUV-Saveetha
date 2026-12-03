(() => {
  const $ = (s, r=document) => r.querySelector(s), $$ = (s,r=document)=>[...r.querySelectorAll(s)];
  const categories=['Scientific','Fuel','Food','Medical','Hazmat','Cold-chain'], destinations=['Maitri','Bharati','Himadri'];
  const names=['Aarav Sharma','Ananya Iyer','Kabir Menon','Ishita Rao','Arjun Nair','Meera Kapoor','Rohan Das','Tara Sen','Dev Patel','Nisha Bose','Karan Gill','Diya Thomas','Vikram Reddy','Sara Khan','Neil Joseph','Aditi Verma','Manav Singh','Leela Pillai','Samar Roy','Ira Dutta','Aditya Bhat','Maya George','Rehan Ali','Pooja Nambiar','Ritvik Saha','Kavya Jain','Nikhil Rao','Rhea Mathew','Farhan Qureshi','Sana Mukherjee','Yash Kulkarni','Noor Ahmed','Mohan Lal','Esha Banerjee','Aman Khanna'];
  const DB='dhruv-polar-v1';let db, state, page='base', toastTimer, sosTimer, holdStarted=false, demoStep=0;
  const initial=()=>({mission:'Antarctic / 44th expedition',crates:Array.from({length:60},(_,i)=>({id:`DHR-${String(2026).slice(2)}-${String(i+1).padStart(3,'0')}`,name:['Ice-core drill assembly','Diesel transfer pump','Winter stores ration','Field medical kit','GNSS receiver case','Emergency shelter set','Battery array module','Water purification unit'][i%8],category:categories[i%6],weight:[18,62,245,11,33,76][i%6],destination:destinations[i%3],status:['Delivered','On Ice','In Transit','Packed','Loaded','Delivered'][i%6],priority:i%11===0,fragile:i%7===0,updated:Date.now()-i*3600000})),inventory:[{name:'Diesel fuel',station:'Maitri',days:18,min:22,qty:820,unit:'L',critical:true},{name:'Dry food stores',station:'Maitri',days:41,min:30,qty:1100,unit:'kg',critical:true},{name:'Medical oxygen',station:'Bharati',days:12,min:20,qty:38,unit:'cyl',critical:true},{name:'Heating spares',station:'Bharati',days:26,min:18,qty:64,unit:'kits',critical:true},{name:'Fresh provisions',station:'Himadri',days:33,min:25,qty:540,unit:'kg',critical:false},{name:'Generator oil',station:'Himadri',days:9,min:16,qty:92,unit:'L',critical:true}],people:names.map((name,i)=>({name,role:['Expedition Leader','Glaciologist','Logistics Officer','Station Manager','Medical Officer'][i%5],location:['Maitri Station','Bharati Station','On board ship','Field party 04','Cape Town'][i%5],status:i%13===0?'Field party':'On station',checkin:i%13===0?'RETURN 18:00':'CHECKED IN'})),incidents:[{title:'Field party 04 late check-in',level:'OVERDUE',where:'Queen Maud Land · 12 km NE',time:'14:08 IST'},{title:'Medical stores below winter threshold',level:'STOCK',where:'Bharati Station',time:'11:46 IST'}],legs:[{from:'Chennai Port',to:'Cape Town',asset:'MV Vasiliy Golovnin',date:'08 Dec 2026',status:'ARRIVED',capacity:72,load:68},{from:'Cape Town',to:'Ice Shelf',asset:'MV Vasiliy Golovnin',date:'14 Dec 2026',status:'MOVING',capacity:90,load:77},{from:'Ice Shelf',to:'Maitri Station',asset:'Sikorsky Mi-8 / Convoy 02',date:'22 Dec 2026',status:'PLANNED',capacity:100,load:48}],events:[{id:'DHR-26-014',title:'Crate arrived at Maitri Station',by:'R. Menon · Station Manager',time:'13:42 IST'}],queue:[],offline:false,whiteout:false,night:false,role:'LOGISTICS OFFICER'});
  function openDB(){return new Promise(resolve=>{if(!('indexedDB'in window)){resolve(null);return}const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore('kv');req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null)})}
  function dbGet(key){return new Promise(resolve=>{if(!db){resolve(null);return}const q=db.transaction('kv').objectStore('kv').get(key);q.onsuccess=()=>resolve(q.result||null);q.onerror=()=>resolve(null)})}
  function dbSet(key,val){return new Promise(resolve=>{if(!db){resolve();return}const q=db.transaction('kv','readwrite').objectStore('kv').put(val,key);q.onsuccess=()=>resolve();q.onerror=()=>resolve()})}
  async function persist(){recordChanges();await storeSync();renderHeader();scheduleSync()}
  async function start(){db=await openDB();state=await dbGet('state');if(!state){try{state=JSON.parse(localStorage.getItem('dhruv-state')||'null')}catch{} }if(!state){state=initial();await dbSet('state',state);saveLocal()}await prepareSync();applyTheme();renderHeader();render();scheduleSync();if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('/sw.js').catch(()=>{});$('#missionSelect').value=state.mission}
  function saveLocal(){try{localStorage.setItem('dhruv-state',JSON.stringify(state))}catch{}}
  async function commit(action){await persist(action);render()}
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function notify(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2600)}
  function renderHeader(){
    const offline=state.offline||!navigator.onLine;
    const count=state.outbox.length, conflicts=state.conflicts.filter(c=>c.slug===missionKey()).length;
    $('#connectionLabel').textContent=offline?'OFFLINE':state.satellite||lastLatency>1500?'SATELLITE-SLOW':live?'ONLINE':'OFFLINE';
    $('#pendingLabel').textContent=count+' PENDING';
    $('#connectionBtn').classList.toggle('unsynced',count>0);
    $('#connectionBtn').setAttribute('aria-pressed',String(!!state.offline));
    $('#demoMode').textContent=live?'LIVE · Supabase':'DEMO MODE · local only';
    $('#whiteoutBtn').setAttribute('aria-pressed',!!state.whiteout);
    $('#satelliteBtn').setAttribute('aria-pressed',!!state.satellite);
    $('#conflictBtn').textContent=conflicts+' CONFLICTS';
    $('#conflictBtn').hidden=!conflicts;
    $('#roleBtn').textContent=state.role+'⌄';
  }
  function applyTheme(){document.body.classList.toggle('night',!!state.night);document.body.classList.toggle('whiteout',!!state.whiteout);document.body.classList.toggle('satellite',!!state.satellite)}
  function pageTitle(k){return ({base:'BASE CAMP',voyage:'VOYAGE BOARD',crates:'CRATE LEDGER',larder:'LARDER',muster:'MUSTER'})[k]}
  function navigate(k){page=k;$$('.stop').forEach(s=>s.classList.toggle('active',s.dataset.page===k));render();$('#main').focus({preventScroll:true});window.scrollTo({top:0,behavior:'smooth'})}
  function head(k,desc,buttons=''){return `<div class="page-head"><div><div class="page-kicker">DHRUV / ${pageTitle(k)}</div><h1>${pageTitle(k)}</h1><p>${desc}</p></div><div class="actions">${buttons}</div></div>`}
  function panelHead(title,stamp){return `<div class="panel-head"><h2>${title}</h2><span>${stamp}</span></div>`}
  function dial(label,value,sub,cls=''){return `<div class="instrument ${cls}"><span class="dial"></span><label>${label}</label><strong>${value}</strong><small>${sub}</small></div>`}
  function render(){const m=$('#main');if(page==='base')m.innerHTML=basePage();if(page==='voyage')m.innerHTML=voyagePage();if(page==='crates')m.innerHTML=cratesPage();if(page==='larder')m.innerHTML=larderPage();if(page==='muster')m.innerHTML=musterPage();wirePage()}
  function basePage(){const delivered=state.crates.filter(c=>c.status==='Delivered').length;return `${head('base','The route, readiness and people at a glance.',`<button class="button secondary" data-action="report">↓ EXPORT REPORT (PDF)</button><button class="button" data-action="demo">▶ 3-MIN DEMO</button>`)}<section class="overview-grid"><article class="panel">${panelHead('THE VOYAGE SPINE','SIMULATED POSITIONS')}<div class="route-map">${missionKey()==='arctic'?'<div class="board-route"><span>LONGYEARBYEN</span><span class="board-line"></span><span>NY-ALESUND</span><span class="board-line"></span><span>HIMADRI</span></div>':`<svg class="map-svg" viewBox="0 0 680 220" role="img" aria-label="Route from Chennai via Cape Town and ice shelf to Maitri station"><path class="contour" d="M0 38c58-31 120 19 175-4s83-45 149-12 104 14 165-2 122 10 191-18M0 61c58-31 120 19 175-4s83-45 149-12 104 14 165-2 122 10 191-18M0 167c58-31 120 19 175-4s83-45 149-12 104 14 165-2 122 10 191-18M0 188c58-31 120 19 175-4s83-45 149-12 104 14 165-2 122 10 191-18"/><path class="route-line" d="M57 117 C155 62 204 158 315 115 S458 77 614 101"/><g fill="var(--paper)" stroke="var(--crevasse)" stroke-width="2"><circle cx="57" cy="117" r="7"/><circle cx="228" cy="112" r="7"/><circle cx="423" cy="111" r="7"/><circle cx="614" cy="101" r="8" fill="var(--orange)" stroke="var(--orange)"/></g><circle cx="475" cy="93" r="5" fill="var(--orange)"><animate attributeName="cx" values="255;475;475" dur="4s" fill="freeze"/></circle><text class="map-label" x="35" y="145">CHENNAI</text><text class="map-small" x="44" y="158">08 DEC · DEPARTED</text><text class="map-label" x="198" y="88">CAPE TOWN</text><text class="map-small" x="205" y="101">PORT · CLEARED</text><text class="map-label" x="391" y="143">ICE SHELF</text><text class="map-small" x="399" y="156">APPROACHING</text><text class="map-label" x="586" y="78">MAITRI</text><text class="map-small" x="581" y="90">STATION</text></svg><div class="route-meta"><span class="tag">MV V. GOLovnIN <b class="status dark">MOVING</b></span><span class="tag">ETA 22 DEC · 18 DAYS</span><span class="tag">LEG 02 / 04</span></div>`}</div></article><article class="panel">${panelHead('FIELD INSTRUMENTS',esc(state.mission.toUpperCase()))}<div class="gauges">${dial('CARGO DELIVERED',`${Math.round(delivered/Math.max(1,state.crates.length)*100)}%`,`${delivered} / ${state.crates.length} MANIFEST ITEMS`)}${dial('LOWEST SUPPLY',state.inventory.length?Math.min(...state.inventory.map(i=>i.days))+' d':'—','CURRENT EXPEDITION','alert')}${dial('PEOPLE ON ICE',state.people.filter(p=>p.location.includes('Station')||p.status==='Field party').length,'CURRENT EXPEDITION')}${dial('OPEN ALERTS',String(state.incidents.filter(i=>i.status!=='RESOLVED').length).padStart(2,'0'),'CURRENT EXPEDITION','alert')}</div></article></section><section class="lower-grid"><article class="panel">${panelHead('MOVEMENT LOG','LAST 24 HOURS')}<div class="list">${state.legs.map(l=>`<div class="list-row"><div><b>${esc(l.from)} → ${esc(l.to)}</b><small>${esc(l.asset)} · ${esc(l.date)}</small></div><span class="status ${l.status==='MOVING'?'warn':'dark'}">${l.status}</span></div>`).join('')}</div></article><article class="panel">${panelHead('STATION SUPPLY','DAYS OF SUPPLY')}<div class="stock">${state.inventory.slice(0,4).map(stockLine).join('')}</div></article><article class="panel">${panelHead('SUPPLY BURN-DOWN','FORECAST · 30 DAYS')}<div class="chart">${forecast()}</div></article></section><div class="alert-strip"><div class="alert-left"><span class="alert-mark">!</span><div><b>${esc(state.incidents[0]?.title||'No active incidents')}</b><br><small>${esc(state.incidents[0]?.where||'All stations reporting')}</small></div></div><button class="button small" data-go="muster">OPEN MUSTER →</button></div>`}
  function stockLine(i){return `<div class="stock-line"><div class="stock-label"><span>${esc(i.name)} · ${esc(i.station)}</span><small>${i.days} DAYS</small></div><div class="bar ${i.days<i.min?'low':''}"><i style="width:${Math.min(100,i.days/i.min*100)}%"></i></div></div>`}
  function voyagePage(){return `${head('voyage','Schedule legs, manage capacity and prepare every departure.',`<button class="button secondary" data-action="checklist">☷ PHASE CHECKLIST</button><button class="button" data-action="add-leg">＋ ADD LEG</button>`)}<div class="summary-row">${dial('PLANNED LEGS',state.legs.length,'CURRENT EXPEDITION')}${dial('AT SEA','01','MV V. GOLOVNIN','')}${dial('NEXT DEPARTURE','14 DEC','CAPE TOWN → ICE')}${dial('CAPACITY WATCH','01','LEG LOAD ABOVE 80%','alert')}</div><section class="panel">${panelHead('EXPEDITION 44 · ROUTE PLAN','DRAG LEGS TO REORDER')}<div class="route-board"><div class="board-route"><span class="board-stop">CHENNAI<br><small>PORT</small></span><span class="board-line"><i></i></span><span class="board-stop">CAPE TOWN<br><small>PORT</small></span><span class="board-line"><i></i></span><span class="board-stop">ICE SHELF<br><small>LANDING</small></span><span class="board-line"><i></i></span><span class="board-stop">MAITRI<br><small>STATION</small></span></div><div class="leg-list">${state.legs.map((l,i)=>`<article class="leg-card" data-leg="${i}"><button class="button small secondary drag-handle" type="button" aria-label="Reorder leg with arrow keys or drag" data-drag="${i}">↕ REORDER</button><h3>${esc(l.from)} → ${esc(l.to)}</h3><p>${esc(l.date)}<br>${esc(l.asset)}<br>${l.load}% CAPACITY UTILIZED</p>${l.load>100?'<span class="status warn">CAPACITY EXCEEDED</span>':''}${state.legs.some(other=>other!==l&&other.asset===l.asset&&new Date(other.date).getTime()===new Date(l.date).getTime())?'<span class="status warn">ASSET DATE CLASH</span>':''}<div class="capacity"><i style="width:${l.load}%;background:${l.load>80?'var(--orange)':'var(--crevasse)'}"></i></div><button class="button small secondary" data-approve="${i}">${l.status==='PLANNED'?'SUBMIT FOR APPROVAL':l.status}</button></article>`).join('')}</div></div></section><section class="panel" style="margin-top:18px">${panelHead('PRE-DEPARTURE CHECKLIST','PHASE 01 · 04')}<div class="list">${['Cargo manifest reconciled','Vessel cold-weather inspection signed','Medical and emergency stores verified','Station receiving team confirmed'].map((x,i)=>`<div class="list-row"><div><b>${x}</b><small>${i<2?'LOGISTICS OFFICER · COMPLETE':'EXPEDITION LEADER · REQUIRED'}</small></div><input type="checkbox" aria-label="${x}" ${i<2?'checked':''} /></div>`).join('')}</div></section>`}
  function cratesPage(){return `${head('crates','Every asset, every checkpoint. Search the expedition manifest.',`<button class="button secondary" data-action="scan">⌗ SCAN</button><button class="button secondary" data-action="manifest-pdf">MANIFEST PDF</button><button class="button secondary" data-action="manifest-csv">CSV</button><button class="button secondary" data-action="print-sheet">PRINT LABEL SHEET</button><button class="button" data-action="new-crate">＋ CREATE CRATE</button>`)}<div class="summary-row">${dial('MANIFEST ITEMS',state.crates.length,'ALL EXPEDITIONS')}${dial('IN TRANSIT',state.crates.filter(c=>c.status==='In Transit').length,'3 ACTIVE LEGS')}${dial('ON ICE',state.crates.filter(c=>c.status==='On Ice').length,'AWAITING RECEIPT')}${dial('PRIORITY',state.crates.filter(c=>c.priority).length,'FRAGILE / CRITICAL','alert')}</div><section class="panel">${panelHead('CRATE LEDGER','RFID-READY · CAMERA SCAN')}<div class="list" style="padding-top:14px"><div class="toolbar"><input class="search" id="crateSearch" placeholder="Search ID, item, station…" aria-label="Search crate manifest"><select class="filter" id="catFilter"><option value="">ALL CATEGORIES</option>${categories.map(c=>`<option>${c}</option>`).join('')}</select><select class="filter" id="statusFilter"><option value="">ALL STATUSES</option>${['Packed','Loaded','In Transit','Customs/Port','On Ice','Delivered','Returned'].map(x=>`<option>${x}</option>`).join('')}</select></div><div class="table-wrap"><table class="manifest"><thead><tr><th>CRATE ID / ITEM</th><th>CATEGORY</th><th>WEIGHT</th><th>DESTINATION</th><th>STATUS</th><th></th></tr></thead><tbody id="crateRows">${crateRows(state.crates.slice(0,18))}</tbody></table></div><div class="list-row"><small>SHOWING 18 OF ${state.crates.length} MANIFEST ITEMS</small><button class="button small secondary" data-action="more-crates">LOAD MORE ↓</button></div></div></section>`}
  function crateRows(items){return items.map(c=>`<tr><td><span class="id">${esc(c.id)}</span><br><small>${esc(c.name)}${c.priority?' · PRIORITY':''}</small></td><td>${esc(c.category)}</td><td class="id">${c.weight} kg</td><td>${esc(c.destination)}</td><td><span class="status ${['In Transit','Packed'].includes(c.status)?'warn':'dark'}">${esc(c.status.toUpperCase())}</span></td><td><button class="button small secondary" data-crate="${esc(c.id)}">VIEW</button></td></tr>`).join('')}
  function larderPage(){return `${head('larder','Station stock shown as days of supply, with thresholds and a field stock-take.',`<button class="button secondary" data-action="consumption">＋ LOG USE</button><button class="button" data-action="stocktake">⌗ QUICK STOCK-TAKE</button>`)}<div class="summary-row">${dial('STATIONS',new Set(state.inventory.map(i=>i.station)).size,[...new Set(state.inventory.map(i=>i.station))].map(esc).join(' · '))}${dial('STOCK ITEMS',state.inventory.length,'TRACKED CATEGORIES')}${dial('REORDER FLAGS',state.inventory.filter(i=>i.days<i.min).length,'BELOW MINIMUM','alert')}${dial('WINTER STORES','86%','READINESS · ALL STATIONS')}</div><div class="section-grid"><section class="panel">${panelHead('STATION INVENTORY','DAYS OF SUPPLY REMAINING')}${state.inventory.map((i,index)=>`<div class="inventory-card"><div class="inventory-title"><b>${esc(i.name)} ${i.critical?'<span class="tag">· WINTER CRITICAL</span>':''}</b><small>${esc(i.station).toUpperCase()}</small></div><div class="stock-line"><div class="stock-label"><span>${i.days} days remaining <small>· MIN ${i.min} DAYS</small></span><b class="${i.days<i.min?'status warn':'status dark'}">${i.days<i.min?'REORDER NOW':'ON TRACK'}</b></div><div class="bar ${i.days<i.min?'low':''}"><i style="width:${Math.min(100,i.days/i.min*100)}%"></i></div></div><div class="tag">${i.qty} ${i.unit} ON HAND</div></div>`).join('')}</section><section class="panel">${panelHead('CONSUMPTION & ALERTS','RECENT FIELD LOG')}<div class="timeline">${state.events.slice(0,8).map(e=>`<div class="event"><span class="event-time">${esc(e.time)}</span><div><b>${esc(e.title)}</b><p>${esc(e.by)}</p></div></div>`).join('')}</div></section></div>`}
  function musterPage(){return `${head('muster','Know who is where. Check in field parties and raise an emergency.',`<button class="button secondary" data-action="checkin">＋ CHECK-IN</button><button class="button" data-action="fieldparty">↗ FIELD PARTY</button>`)}<div class="summary-row">${dial('PEOPLE ON ICE',state.people.filter(p=>p.location.includes('Station')||p.status==='Field party').length,'CURRENT EXPEDITION')}${dial('FIELD PARTIES',state.parties.filter(p=>p.status==='OUT').length,'SIGNED OUT')}${dial('OVERDUE CHECK-INS',state.parties.filter(p=>p.status==='OUT'&&p.returnAt<Date.now()).length,'FIELD PARTIES','alert')}${dial('INCIDENTS OPEN',state.incidents.filter(i=>i.status!=='RESOLVED').length,'ESCALATION ACTIVE','alert')}</div><div class="section-grid"><section class="panel">${panelHead('PERSONNEL MOVEMENT','LAST REPORT · 14:08 IST')}<div class="list">${state.people.slice(0,12).map(p=>`<div class="person-card"><span class="avatar">${p.name.split(' ').map(x=>x[0]).join('').slice(0,2)}</span><div><b>${esc(p.name)}</b><div class="person-meta">${esc(p.role)} · ${esc(p.location)}</div></div><span class="status ${p.status==='Field party'?'warn':'dark'}" style="margin-left:auto">${esc(p.checkin)}</span></div>`).join('')}<button class="button small secondary" data-action="more-people">SHOW FULL ROSTER</button>${state.parties.filter(p=>p.status==='OUT').map(p=>`<p><b>${esc(p.name)}</b> · ${esc(p.route)} · ${p.returnAt<Date.now()?'<strong class="status warn">OVERDUE</strong>':esc(new Date(p.returnAt).toLocaleTimeString())}</p>`).join('')}${canViewMedical()?'<button class="button secondary" data-action="medical">EMERGENCY ROSTER</button>':''}</div></section><section><div class="sos-panel"><label><input id="soundToggle" type="checkbox" ${state.sound?'checked':''}> SOS SOUND</label><h2>EMERGENCY SOS</h2><p>Press and hold for 3 seconds to activate the response ladder.<br><strong>SIMULATED DELIVERY: no SMS or satellite link in this prototype</strong></p><button class="sos-ring" id="sosButton" aria-label="Press and hold for three seconds to send SOS">HOLD<small>3 SECONDS</small></button><p style="margin:16px 0 0;font:9px 'IBM Plex Mono',monospace">STATION MANAGER → EXPEDITION LEADER → NCPOR</p></div><article class="panel" style="margin-top:14px">${panelHead('INCIDENT LOG','ESCALATION STATUS')}<div class="timeline">${state.incidents.map(i=>`<div class="event"><span class="event-time">${esc(i.time)}</span>${incidentControls(i)}</div>`).join('')}</div></article></section></div>`}
  function wirePage(){ $$('[data-page]').forEach(x=>x.onclick=()=>navigate(x.dataset.page));$$('[data-go]').forEach(x=>x.onclick=()=>navigate(x.dataset.go));$$('[data-action]').forEach(x=>x.onclick=()=>action(x.dataset.action));$$('[data-approve]').forEach(x=>x.onclick=()=>approve(Number(x.dataset.approve)));wireLegDrag();const search=$('#crateSearch');if(search){let timer;search.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(search.isConnected)filterCrates()},120)}}['catFilter','statusFilter'].forEach(id=>{const el=$('#'+id);if(el)el.onchange=filterCrates});const sos=$('#sosButton');if(sos){const begin=e=>{e.preventDefault();holdStarted=true;sos.classList.add('holding');sosTimer=setTimeout(()=>{if(holdStarted){sos.classList.remove('holding');raiseSOS()}},3000)};const end=()=>{holdStarted=false;clearTimeout(sosTimer);sos.classList.remove('holding')};sos.onpointerdown=begin;sos.onkeydown=e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat)begin(e)};sos.onkeyup=end;['pointerup','pointerleave','pointercancel','blur'].forEach(ev=>sos.addEventListener(ev,end))}}
  function filteredCrates(){const q=($('#crateSearch').value||'').toLowerCase(),cat=$('#catFilter').value,st=$('#statusFilter').value;return state.crates.filter(c=>(!q||`${c.id} ${c.name} ${c.destination}`.toLowerCase().includes(q))&&(!cat||c.category===cat)&&(!st||c.status===st))}
  function filterCrates(){const list=filteredCrates();$('#crateRows').innerHTML=crateRows(list.slice(0,100))||`<tr><td colspan="6" class="empty">No crates match. Try another filter.</td></tr>`}
  function modal(title,body){$('#modalBody').innerHTML=`<div class="page-kicker">DHRUV / FIELD LOG</div><h2 class="modal-title">${title}</h2>${body}`;const d=$('#modal');if(!d.open)d.showModal()}
  function action(a){if(a==='report')return pdfReport(false);if(a==='manifest-pdf')return pdfReport(true);if(a==='manifest-csv')return exportReport();if(a==='print-sheet')return printLabels();if(a==='demo')return runDemo();if(a==='medical'&&canViewMedical())return modal('Emergency roster · fictional',state.people.map((p,i)=>`<p>${esc(p.name)} · ${esc(p.bloodGroup||['O+','A+','B+','AB+'][i%4])} · ${esc(p.emergencyContact||'Demo contact '+(100+i))} · ${missionKey()==='arctic'?'Via Longyearbyen':'Via station team and vessel'}</p>`).join(''));if(a==='new-crate')return modal('Create crate',`<div class="form-grid"><div class="field"><label>ITEM NAME</label><input name="name" required placeholder="e.g. Core sampler assembly"></div><div class="field"><label>CATEGORY</label><select name="category">${categories.map(x=>`<option>${x}</option>`).join('')}</select></div><div class="field"><label>WEIGHT (KG)</label><input name="weight" type="number" min="0" required value="24"></div><div class="field"><label>DESTINATION</label><select name="destination">${(missionKey()==='arctic'?['Himadri','Ny-Alesund']:['Maitri','Bharati']).map(x=>`<option>${x}</option>`).join('')}</select></div><div class="field"><label>FLAGS</label><select name="priority"><option value="false">Standard</option><option value="true">Priority / fragile</option></select></div></div><div class="modal-actions"><button class="button" type="submit" data-submit="crate">CREATE & PRINT LABEL</button><button class="button small secondary" type="button" data-action="png">DOWNLOAD PNG</button></div>`);if(a==='scan')return scan();if(a==='more-crates'){const body=$('#crateRows');body.innerHTML=crateRows(state.crates);notify(`Showing all ${state.crates.length} crates`)}if(a==='stocktake'||a==='consumption')return modal(a==='stocktake'?'Quick stock-take':'Log consumption',`<div class="form-grid"><div class="field full"><label>STATION ITEM</label><select name="item">${state.inventory.map((i,n)=>`<option value="${n}">${esc(i.name)} · ${esc(i.station)} (${i.days} days)</option>`).join('')}</select></div><div class="field"><label>CHANGE QUANTITY (${a==='stocktake'?'+ / −':'USED'})</label><input name="qty" type="number" required value="${a==='stocktake'?'12':'6'}"${a==='consumption'?' min="1"':''}></div><div class="field"><label>NOTE</label><input name="note" placeholder="Field issue / stock correction"></div></div><div class="modal-actions"><button class="button" type="submit" data-submit="stock" data-mode="${a}">SAVE OFFLINE</button></div>`);if(a==='fieldparty'||a==='checkin')return modal(a==='fieldparty'?'Sign out field party':'Personnel check-in',`<div class="form-grid"><div class="field full"><label>TEAM MEMBER</label><select name="person">${state.people.map((p,i)=>`<option value="${i}">${esc(p.name)} · ${esc(p.role)}</option>`).join('')}</select></div><div class="field"><label>LOCATION / ROUTE</label><input name="location" value="Field party 05 · South Ridge"></div><div class="field"><label>EXPECTED RETURN</label><input name="return" type="time" required value="18:00"></div><div class="field full"><label>RADIO CHECK-IN PLAN</label><input name="note" value="Every 2 hours via satellite"></div></div><div class="modal-actions"><button class="button" type="submit" data-submit="person" data-mode="${a}">SAVE TO FIELD LOG</button></div>`);if(a==='checklist')return modal('Phase checklist',`<p>Pre-departure checks are tracked by role. Complete all four before submitting the departure plan for Expedition Leader approval.</p><ul><li>✓ Cargo manifest reconciled</li><li>✓ Vessel cold-weather inspection</li><li>□ Medical and emergency stores verified</li><li>□ Station receiving team confirmed</li></ul><div class="modal-actions"><button class="button" value="cancel">CLOSE</button></div>`);if(a==='more-people'){const list=$('.section-grid .list');list.innerHTML=state.people.map(p=>`<div class="person-card"><span class="avatar">${p.name.split(' ').map(x=>x[0]).join('').slice(0,2)}</span><div><b>${esc(p.name)}</b><div class="person-meta">${esc(p.role)} · ${esc(p.location)}</div></div><span class="status dark" style="margin-left:auto">${esc(p.checkin)}</span></div>`).join('')}}
  async function onModalSubmit(e){const btn=e.submitter;if(!btn?.dataset.submit)return;e.preventDefault();const f=new FormData(e.target);if(btn.dataset.submit==='crate'){const id='DHR-'+crypto.randomUUID().slice(0,12).toUpperCase(),c={id,name:f.get('name'),category:f.get('category'),weight:Number(f.get('weight')),destination:f.get('destination'),status:'Packed',priority:f.get('priority')==='true',fragile:f.get('priority')==='true',updated:Date.now()};state.crates.unshift(c);state.events.unshift({id,title:`${c.id} created · ${c.name}`,by:`${state.role} · Chennai Port`,time:'NOW · LOCAL'});$('#modal').close();await commit('CREATE CRATE');navigate('crates');viewCrate(id);return}if(btn.dataset.submit==='stock'){const item=state.inventory[Number(f.get('item'))],n=Number(f.get('qty')),change=Math.abs(n),delta=btn.dataset.mode==='consumption'?-change:n;if(!item||!Number.isFinite(n)||!n)return;const dailyUse=item.dailyUse||item.qty/Math.max(1,item.days)||1;item.dailyUse=dailyUse;item.qty=Math.max(0,item.qty+delta);item.days=Math.floor(item.qty/dailyUse);state.events.unshift({id:'STOCK',title:`${item.name}: ${delta<0?'consumption logged':'stock count updated'} (${f.get('note')||change+' '+item.unit})`,by:`${state.role} · ${item.station}`,time:'NOW · LOCAL'});$('#modal').close();await commit('STOCK UPDATE');return}if(btn.dataset.submit==='person'){const p=state.people[Number(f.get('person'))];p.location=f.get('location');p.status=btn.dataset.mode==='fieldparty'?'Field party':'On station';if(p.status==='Field party'){const [hour,minute]=String(f.get('return')).split(':').map(Number);const returnAt=new Date().setHours(hour,minute,0,0);if(!Number.isFinite(returnAt))return notify('Enter an expected return time');state.parties.unshift({personId:p._id,name:p.name,route:p.location,returnAt,status:'OUT'})}else for(const party of state.parties.filter(x=>x.personId===p._id&&x.status==='OUT'))party.status='RETURNED';p.checkin=p.status==='Field party'?`RETURN ${f.get('return')}`:'CHECKED IN';state.events.unshift({id:'MUSTER',title:`${p.name} ${p.status==='Field party'?'signed out to field party':'checked in'}`,by:`${state.role} · ${f.get('location')}`,time:'NOW · LOCAL'});$('#modal').close();await commit('PERSONNEL MOVEMENT')}}
  function viewCrate(id){const c=state.crates.find(x=>x.id===id);if(!c)return;const checkpoints=['Packed','Loaded','In Transit','Customs/Port','On Ice','Delivered','Returned'],index=checkpoints.indexOf(c.status),next=checkpoints.slice(index+1,index+2),opts=(next.length?next:[c.status]).map(x=>`<option ${c.status===x?'selected':''}>${x}</option>`).join('');modal(c.id,`<div class="tag">${esc(c.category)} · ${c.weight} KG · ${esc(c.destination)}</div><div class="qr-label"><img class="crate-qr" src="${labelImage(c.id)}" alt="Scannable crate QR code"><div><b style="font:700 24px 'Big Shoulders Stencil Display'">${esc(c.name)}</b><p class="mono">${esc(c.id)}<br>${esc(c.destination).toUpperCase()} · ${c.weight} KG</p><button class="button small secondary" data-action="print">PRINT LABEL</button></div></div><label class="field"><span class="eyebrow">UPDATE CHECKPOINT</span><select id="crateStatus">${opts}</select></label><div class="timeline">${state.custody.filter(e=>e.crateId===c._id).map(e=>`<div class="event"><span class="event-time">${esc(new Date(e.at).toLocaleString())}</span><div><b>${esc(e.status)}</b><p>${esc(e.actor)} · ${esc(e.station)} · ${geoLabel(e.location)}</p></div></div>`).join('')||'<p>No custody events recorded.</p>'}</div><div class="modal-actions"><button class="button" type="button" ${next.length?'':'disabled'} data-action="save-status" data-id="${esc(c.id)}">RECORD CHECKPOINT</button></div>`);$$('[data-action]', $('#modal')).forEach(x=>x.onclick=()=>{if(x.dataset.action==='save-status'){x.disabled=true;saveStatus(x.dataset.id);}if(x.dataset.action==='print')window.print();if(x.dataset.action==='png')downloadLabel(c)})}
  async function saveStatus(id){const c=state.crates.find(x=>x.id===id);if(!c)return;const status=$('#crateStatus').value;const mission=state.mission;const location=await getPosition();if(mission!==state.mission)return;c.status=status;c.updated=Date.now();state.custody.unshift({crateId:c._id,status:c.status,actor:state.role,station:c.destination,at:new Date().toISOString(),location,simulated:!location});$('#modal').close();await commit('CUSTODY UPDATE');notify('Checkpoint saved to offline custody log')}
  async function approve(i){const l=state.legs[i];if(l.status==='PLANNED'){l.status='SUBMITTED';await commit('LEG SUBMITTED');notify('Route submitted for Expedition Leader approval')}else if(l.status==='SUBMITTED'){if(state.role!=='EXPEDITION LEADER')return notify('Expedition Leader approval required');l.status='APPROVED';await commit('LEG APPROVED');notify('Expedition leg approved')}}
  const escalationStages = ['Station Manager', 'Expedition Leader', 'NCPOR control room'];
  const escalationDelay = 20000;
  const canRespond = () => ['STATION MANAGER', 'EXPEDITION LEADER'].includes(state.role);
  const canViewMedical = () => ['MEDICAL OFFICER', 'EXPEDITION LEADER'].includes(state.role);
  function getPosition() {
    return new Promise(resolve => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude, simulated: false }),
        () => resolve(null), { timeout: 4000, maximumAge: 60000 }
      );
    });
  }
  function addIncidentEvent(incident, title, actor = state.role) {
    state.incidentEvents.unshift({ incidentId: incident._id, title, actor, at: new Date().toISOString() });
  }
  function announceSOS() {
    $('#sosBanner').hidden = false;
    if (!state.sound) return;
    try {
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      gain.gain.value = 0.07;
      oscillator.frequency.value = 720;
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.25);
      oscillator.onended = () => context.close();
    } catch {}
  }
  async function raiseSOS() {
    const mission = state.mission;
    const person = state.people.find(p => p.role.toUpperCase() === state.role) || state.people[0];
    const station = missionKey() === 'arctic' ? 'Himadri' : person?.location?.includes('Bharati') ? 'Bharati' : 'Maitri';
    const coordinates = { Maitri: [-70.77, 11.73], Bharati: [-69.41, 76.19], Himadri: [78.92, 11.93] };
    const [lat, lon] = coordinates[station];
    const location = await getPosition() || { lat: lat + Math.random() * 0.01, lon: lon + Math.random() * 0.01, simulated: true };
    if (mission !== state.mission) return notify('Return to the previous expedition and retry SOS.');
    const incident = {
      _id: crypto.randomUUID(), sos: true, person: person?.name || state.role, station,
      title: 'SOS · ' + (person?.name || state.role), medicalFlag: !!person,
      location, where: `${location.lat.toFixed(4)}, ${location.lon.toFixed(4)} · ${station}${location.simulated ? ' · SIMULATED GPS' : ''}`,
      time: new Date().toLocaleTimeString(), status: 'OPEN',
      level: escalationStages[0], stage: 0, raisedAt: Date.now()
    };
    state.incidents.unshift(incident);
    addIncidentEvent(incident, 'SIMULATED delivery to ' + incident.level);
    await commit('EMERGENCY SOS');
    announceSOS();
  }
  function incidentControls(incident) {
    const log = state.incidentEvents.filter(event => event.incidentId === incident._id);
    return `<div><b>${esc(incident.title)}</b><p>${esc(incident.where)} · <span class="status warn">${esc(incident.status || incident.level)}</span></p>
      ${incident.sos ? `<p>Medical info flag: ${incident.medicalFlag ? 'Yes' : 'No'} · ${esc(incident.level)}</p>` : ''}
      ${log.sort((a,b) => a.at.localeCompare(b.at)).map(event => `<small>${esc(new Date(event.at).toLocaleTimeString())} · ${esc(event.title)} · ${esc(event.actor)}</small><br>`).join('')}
      ${canRespond() && incident.status !== 'RESOLVED' ? `<button type="button" class="button small secondary" data-incident="${incident._id}" data-response="${incident.status === 'ACKNOWLEDGED' ? 'RESOLVED' : 'ACKNOWLEDGED'}">${incident.status === 'ACKNOWLEDGED' ? 'RESOLVE' : 'ACKNOWLEDGE'}</button>` : ''}</div>`;
  }
  async function tickFieldLog() {
    if (!baseline) return;
    let changed = false;
    for (const incident of state.incidents) {
      if (!incident.sos || incident.status !== 'OPEN') continue;
      const stage = Math.min(escalationStages.length - 1, Math.floor((Date.now() - incident.raisedAt) / escalationDelay));
      if (stage <= incident.stage) continue;
      for (let next = incident.stage + 1; next <= stage; next++) {
        const title = 'SIMULATED delivery to ' + escalationStages[next];
        if (!state.incidentEvents.some(event => event.incidentId === incident._id && event.title === title)) addIncidentEvent(incident, title, 'DHRUV simulator');
      }
      incident.stage = stage;
      incident.level = escalationStages[stage];
      changed = true;
    }
    const overdue = state.parties.filter(p => p.status === 'OUT' && p.returnAt < Date.now()).length;
    if (changed) await persist();
    if ((changed || overdue !== state.overdue) && page === 'muster' && !$('#modal').open && !$('#sosButton')?.classList.contains('holding')) render();
    state.overdue = overdue;
  }
  function geoLabel(location) {
    return location ? `${location.lat.toFixed(4)}, ${location.lon.toFixed(4)}` : 'SIMULATED · GPS unavailable';
  }
  function forecast() {
    const item = [...state.inventory].sort((a,b) => (a.days-a.min)-(b.days-b.min))[0];
    if (!item) return '<p>No station stock records.</p>';
    const max = Math.max(item.days, item.min, 1);
    const y = days => 105 - Math.round(Math.max(0, days) / max * 85);
    return `<svg viewBox="0 0 320 130" role="img" aria-label="Days of supply forecast">
      <path d="M12 ${y(item.days)} L${12 + Math.min(30,item.days)/30*296} ${y(item.days-30)} H308" fill="none" stroke="var(--crevasse)" stroke-width="3"/>
      <path d="M12 ${y(item.min)} H308" stroke="var(--orange)" stroke-dasharray="4 4"/>
      <text x="10" y="127">TODAY</text><text x="270" y="127">+30 DAYS</text></svg>
      <div class="tag">${esc(item.station)} · ${esc(item.name)} · ${item.days <= item.min ? 'AT OR BELOW THRESHOLD' : 'THRESHOLD IN ' + (item.days-item.min) + ' DAYS'}</div>`;
  }
  function moveLeg(from, to) {
    if (from === to || to < 0 || to >= state.legs.length) return;
    state.legs.splice(to,0,state.legs.splice(from,1)[0]);
    state.legs.forEach((leg,index) => { leg.order = index; });
    commit('LEG REORDERED');
  }
  function wireLegDrag() {
    $$('[data-drag]').forEach(handle => {
      handle.onpointerdown = event => {
        handle.setPointerCapture(event.pointerId);
        handle.closest('[data-leg]').classList.add('dragging');
      };
      const clear = () => handle.closest('[data-leg]').classList.remove('dragging');
      handle.onpointercancel = clear;
      handle.onpointerup = event => {
        clear();
        const target = document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-leg]');
        if (target) moveLeg(Number(handle.dataset.drag),Number(target.dataset.leg));
      };
      handle.onkeydown = event => {
        if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        const from = Number(handle.dataset.drag);
        moveLeg(from,from+(['ArrowLeft','ArrowUp'].includes(event.key)?-1:1));
        $(`[data-drag="${Math.max(0,Math.min(state.legs.length-1,from+(['ArrowLeft','ArrowUp'].includes(event.key)?-1:1)))}"]`)?.focus();
      };
    });
  }

  function qrCanvas(id, scale = 5) {
    const code = qrcode(0, 'M');
    code.addData('DHRUV:' + id);
    code.make();
    const count = code.getModuleCount();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = (count + 8) * scale;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#000';
    for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
      if (code.isDark(y, x)) context.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
    }
    return canvas;
  }
  function labelImage(id) {
    return qrCanvas(id).toDataURL('image/png');
  }
  function downloadLabel(crate) {
    const qr = qrCanvas(crate.id, 8);
    const label = document.createElement('canvas');
    label.width = 680;
    label.height = qr.height + 32;
    const ctx = label.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, label.width, label.height);
    ctx.drawImage(qr, 16, 16);
    ctx.fillStyle = '#0b1620';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(crate.id, qr.width + 32, 62);
    ctx.font = '18px sans-serif';
    ctx.fillText(crate.name, qr.width + 32, 102, 350);
    ctx.fillText(crate.destination + ' · ' + crate.weight + ' kg', qr.width + 32, 137, 350);
    const link = document.createElement('a');
    link.href = label.toDataURL();
    link.download = crate.id + '.png';
    link.click();
  }
  function printLabels() {
    const sheet = document.createElement('section');
    sheet.id = 'labelSheet';
    sheet.innerHTML = filteredCrates().map(c => `<article><img src="${labelImage(c.id)}" alt=""><div><b>${esc(c.id)}</b><p>${esc(c.name)}</p><small>${esc(c.destination)} · ${c.weight} kg</small></div></article>`).join('');
    document.body.append(sheet);
    window.addEventListener('afterprint', () => sheet.remove(), { once: true });
    window.print();
  }
  function openScanned(value) {
    const code = value.trim().toUpperCase();
    const id = code.startsWith('DHRUV:') ? code.slice(6) : code;
    if (!state.crates.some(crate => crate.id === id)) return false;
    $('#modal').close();
    viewCrate(id);
    return true;
  }
  async function scan() {
    modal('Scan crate label', `<p>Scan a QR label or enter the crate ID.</p>
      <video id="scanVideo" autoplay muted playsinline hidden style="width:100%;max-height:300px"></video>
      <button type="button" class="button secondary" id="startCamera">START CAMERA</button>
      <label class="field">SCAN FROM IMAGE<input type="file" accept="image/*" id="scanImage"></label>
      <label class="field">CRATE ID<input id="scanInput" placeholder="DHR-26-001"></label>
      <div class="modal-actions"><button type="button" class="button" id="openScanned">OPEN CRATE</button></div>`);
    const video = $('#scanVideo');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let detector;
    try { if (window.BarcodeDetector) detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch {}
    const decode = async (source, width, height) => {
      const scale = Math.min(1, 1000 / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      if (detector) {
        try {
          const [barcode] = await detector.detect(canvas);
          if (barcode) return barcode.rawValue;
        } catch {}
      }
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return jsQR(pixels.data, pixels.width, pixels.height)?.data;
    };
    let active = true, stream;
    $('#modal').addEventListener('close', () => {
      active = false;
      stream?.getTracks().forEach(track => track.stop());
    }, { once: true });
    $('#openScanned').onclick = () => {
      if (!openScanned($('#scanInput').value)) notify('No matching crate in this expedition');
    };
    $('#scanImage').onchange = async event => {
      const file = event.target.files[0];
      if (!file) return;
      try {
        const image = await createImageBitmap(file);
        const code = await decode(image, image.width, image.height).finally(() => image.close());
        if (active && (!code || !openScanned(code))) notify('No matching crate QR found in image');
      } catch { notify('Unable to read that image'); }
    };
    $('#startCamera').onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!active) return stream.getTracks().forEach(track => track.stop());
        video.srcObject = stream;
        video.hidden = false;
        await video.play();
        const frame = async () => {
          if (!active) return;
          try {
            const code = await decode(video, video.videoWidth, video.videoHeight);
            if (active && code && openScanned(code)) return;
          } catch {}
          if (active) setTimeout(frame, 150);
        };
        frame();
      } catch {
        stream?.getTracks().forEach(track => track.stop());
        button.disabled = false;
        notify('Camera unavailable. Try image upload or manual entry.');
      }
    };
  }
  function pdfReport(manifest) {
    const doc = new window.jspdf.jsPDF();
    doc.setFontSize(19);
    doc.text(manifest ? 'DHRUV cargo manifest' : 'DHRUV expedition report', 14, 18);
    doc.setFontSize(10);
    doc.text([state.mission, `${new Date().toLocaleString()} | ${state.role}`], 14, 26);
    const table = (head, body, options = {}) => doc.autoTable({
      head: [head], body, startY: doc.lastAutoTable ? doc.lastAutoTable.finalY + 8 : 40,
      headStyles: { fillColor: [31, 111, 139] }, ...options
    });
    if (manifest) {
      const crates = filteredCrates();
      table(['QR', 'Crate / item', 'Category', 'kg', 'Destination', 'Status'],
        crates.map(c => ['', `${c.id}\n${c.name}`, c.category, c.weight, c.destination, c.status]), {
          rowPageBreak: 'avoid',
          columnStyles: { 0: { cellWidth: 24, minCellHeight: 24 } },
          didDrawCell: ({ column, row, cell, section }) => {
            if (section === 'body' && column.index === 0) doc.addImage(labelImage(crates[row.index].id), 'PNG', cell.x + 2, cell.y + 2, 20, 20);
          }
        });
    } else {
      table(['Route', 'Date', 'Asset', 'Status'], state.legs.map(l => [`${l.from} to ${l.to}`, l.date, l.asset, l.status]));
      table(['Cargo category', 'Items', 'Weight (kg)'], categories.map(category => {
        const items = state.crates.filter(c => c.category === category);
        return [category, items.length, items.reduce((total, c) => total + c.weight, 0)];
      }));
      table(['Station', 'Stock', 'Days', 'Threshold', 'Action'], state.inventory.map(i => [i.station, i.name, i.days, i.min, i.days < i.min ? 'REORDER' : 'On track']));
      table(['Open incident', 'Location', 'Status'], state.incidents.filter(i => i.status !== 'RESOLVED').map(i => [i.title, i.where, i.status || i.level]));
    }
    doc.save(manifest ? 'dhruv-manifest.pdf' : 'dhruv-expedition.pdf');
  }
  function exportReport(){const rows=[['ID','Item','Category','Weight kg','Destination','Status'],...filteredCrates().map(c=>[c.id,c.name,c.category,c.weight,c.destination,c.status])];const csv=rows.map(row=>row.map(v=>`"${String(v).replaceAll('"','""')}"`).join(',')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='dhruv-expedition-manifest.csv';a.click();URL.revokeObjectURL(a.href);notify('CSV manifest exported')}
  function runDemo(){demoStep=0;demoNext()}
  const demoSteps=[['01 / PLAN A LEG','Open Voyage Board. Add a leg from Cape Town to the ice shelf and submit it for approval.','voyage'],['02 / CREATE & SCAN A CRATE','Create a cold-chain crate, print its manifest label and record the next checkpoint.','crates'],['03 / STATION STOCK','Log fuel consumption at Maitri. Watch days of supply cross the reorder threshold.','larder'],['04 / FIELD PARTY & SOS','Go offline, sign out a field party, then hold the SOS ring for three seconds.','muster'],['05 / RECONNECT & SYNC','Restore the connection and watch queued field changes sync.','base']];
  function demoNext(){if(demoStep>=demoSteps.length){notify('Demo flow complete. Explore any station along the route.');return}const [title,desc,target]=demoSteps[demoStep++];modal('GUIDED DEMO · '+title,`<p style="font-size:15px;line-height:1.6">${desc}</p><div class="tag">${demoStep} OF ${demoSteps.length} · DEMO DATA SAVES ON THIS DEVICE</div><div class="modal-actions"><button class="button secondary" type="button" data-demo="skip">EXIT</button><button class="button" type="button" data-demo="next">GO TO ${pageTitle(target)} →</button></div>`);$('[data-demo="next"]').onclick=()=>{$('#modal').close();navigate(target);if(demoStep===1)action('add-leg');else if(demoStep===2)action('new-crate');else if(demoStep===3)action('consumption');else if(demoStep===4){state.offline=true;commit('CONNECTION LOST');action('fieldparty')}else if(demoStep===5){state.offline=true;notify('OFFLINE: record a field action, then press SYNC TIDE to reconnect.')}};$('[data-demo="skip"]').onclick=()=>{$('#modal').close();demoStep=demoSteps.length}}
  function addLegModal(){modal('Schedule a route leg',`<div class="form-grid"><div class="field"><label>FROM</label><select name="from"><option>Cape Town</option><option>Chennai Port</option><option>Ice Shelf</option></select></div><div class="field"><label>TO</label><select name="to"><option>Ice Shelf</option><option>Maitri Station</option><option>Bharati Station</option></select></div><div class="field full"><label>VESSEL / FLIGHT / CONVOY</label><input name="asset" required value="MV Vasiliy Golovnin"></div><div class="field"><label>DEPARTURE DATE</label><input name="date" type="date" required value="2026-12-24"></div><div class="field"><label>CAPACITY UTILIZATION %</label><input name="load" type="number" min="0" max="500" value="45" required></div></div><div class="modal-actions"><button class="button" type="submit" data-submit="leg">ADD TO VOYAGE BOARD</button></div>`)}
  function addLegSubmit(e){if(e.submitter?.dataset.submit!=='leg')return;e.preventDefault();const f=new FormData(e.target),load=Number(f.get('load'));state.legs.push({from:f.get('from'),to:f.get('to'),asset:f.get('asset'),date:f.get('date'),status:'PLANNED',capacity:100,order:state.legs.length,load});$('#modal').close();commit('VOYAGE LEG CREATED');notify(load>80?'Capacity warning: this leg exceeds 80% load':'Leg added to draft voyage plan')}
  function stockHandleSubmit(e){if(e.submitter?.dataset.submit==='leg')addLegSubmit(e);else onModalSubmit(e)}
  $('#main').addEventListener('click',e=>{
    const hit=e.target.closest('[data-crate]');if(hit)viewCrate(hit.dataset.crate);
    const response=e.target.closest('[data-incident]');
    if(response&&canRespond()){
      const incident=state.incidents.find(i=>i._id===response.dataset.incident);
      if(incident){incident.status=response.dataset.response;addIncidentEvent(incident,incident.status);commit('INCIDENT RESPONSE')}
    }
  });
  $('#main').addEventListener('change',e=>{if(e.target.id==='soundToggle'){state.sound=e.target.checked;storeSync()}});
  $('#dismissSOS').onclick=()=>{$('#sosBanner').hidden=true};$('#modalForm').addEventListener('submit',stockHandleSubmit);
  $('#connectionBtn').onclick=async()=>{
    state.offline=!state.offline;
    if(state.offline){stream?.close();stream=null}
    await storeSync();
    renderHeader();
    if(!state.offline)scheduleSync();
    notify(state.offline?'SIMULATED connection loss · changes stay on this device':'Connection simulation ended');
  };
  $('#satelliteBtn').onclick=async()=>{state.satellite=!state.satellite;applyTheme();await storeSync();renderHeader()};
  $('#conflictBtn').onclick=reviewConflicts;
  $('#themeBtn').onclick=()=>{state.night=!state.night;applyTheme();persist('THEME')};$('#whiteoutBtn').onclick=()=>{state.whiteout=!state.whiteout;applyTheme();persist('WHITEOUT MODE');render()};$('#roleBtn').onclick=()=>{const roles=['LOGISTICS OFFICER','EXPEDITION LEADER','STATION MANAGER','TEAM MEMBER','MEDICAL OFFICER'],i=(roles.indexOf(state.role)+1)%roles.length;state.role=roles[i];renderHeader();render();persist('ROLE SWITCH');notify(`Demo view: ${state.role}`)};$('#missionSelect').onchange=e=>switchExpedition(e.target.value);
  $$('.stop').forEach(x=>x.onclick=()=>navigate(x.dataset.page));
  window.addEventListener('online',()=>{if(state){renderHeader();scheduleSync()}});window.addEventListener('offline',()=>{stream?.close();stream=null;if(state)renderHeader()});
  const actionOrig=action;action=function(a){if(a==='add-leg')return addLegModal();return actionOrig(a)};
  const collections = {
    legs: 'legs', crates: 'crates', inventory: 'inventory_items', people: 'people',
    incidents: 'incidents', events: 'consumption_log', custody: 'custody_events',
    parties: 'field_parties', incidentEvents: 'incident_events'
  };
  const missionKey = () => state.mission.toLowerCase().startsWith('arctic') ? 'arctic' : 'antarctic';
  const scoped = () => Object.fromEntries(Object.keys(collections).map(key => [key, state[key] || []]));
  let baseline, stream, flushTimer, syncing = false, retry = 1000, lastLatency = 0, live = false;
  let authenticatedRole, requestedSync = false;
  const demoPin = '26062';

  function splitDemo(seed, slug) {
    const arctic = slug === 'arctic';
    const stations = arctic ? ['Himadri', 'Ny-Alesund'] : ['Maitri', 'Bharati'];
    return {
      legs: arctic ? [{ from: 'Longyearbyen', to: 'Ny-Alesund', asset: 'Station transfer', status: 'PLANNED', date: '2026-12-24', load: 35 }] : seed.legs,
      crates: seed.crates.filter(c => stations.includes(c.destination)),
      inventory: seed.inventory.filter(i => stations.includes(i.station)),
      people: seed.people.filter((_, i) => arctic === (i % 3 === 2))
        .map(p => arctic ? { ...p, location: 'Himadri Station' } : p),
      incidents: arctic ? [] : seed.incidents,
      events: arctic ? [] : seed.events,
      custody: [], parties: [], incidentEvents: []
    };
  }

  async function seedIds(bucket, slug) {
    for (const [key, table] of Object.entries(collections)) {
      for (const [index, row] of bucket[key].entries()) {
        if (row._id) continue;
        const input = new TextEncoder().encode(`${slug}/${table}/${row.id || index}`);
        const bytes = await crypto.subtle.digest('SHA-256', input);
        const hex = [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2, '0')).join('');
        row._id = `${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-8${hex.slice(17,20)}-${hex.slice(20,32)}`;
      }
    }
  }

  async function prepareSync() {
    if (!state.datasets) {
      state.datasets = { antarctic: splitDemo(state, 'antarctic'), arctic: splitDemo(state, 'arctic') };
      await seedIds(state.datasets.antarctic, 'antarctic');
      await seedIds(state.datasets.arctic, 'arctic');
      state.outbox = [];
      state.cursors = {};
      state.conflicts = [];
    }
    Object.assign(state, state.datasets[missionKey()]);
    baseline = structuredClone(scoped());
  }

  async function storeSync() {
    state.datasets[missionKey()] = scoped();
    await dbSet('state', state);
    if (!db) saveLocal();
  }

  function recordChanges() {
    const slug = missionKey();
    for (const [key, table] of Object.entries(collections)) {
      const previous = new Map(baseline[key].map(row => [row._id, row]));
      for (const row of state[key]) {
        row._id ||= crypto.randomUUID();
        const old = previous.get(row._id);
        const data = Object.fromEntries(Object.entries(row).filter(([field, value]) => !field.startsWith('_') && (!old || old[field] !== value)));
        if (!Object.keys(data).length) continue;
        const queued = state.outbox.findLast(op => op.slug === slug && op.id === row._id && !op.inFlight && op.role === state.role);
        if (queued) Object.assign(queued.data, data);
        else state.outbox.push({ slug, table, id: row._id, data, expectedVersion: row._version || 0, role: state.role });
      }
    }
    baseline = structuredClone(scoped());
  }

  async function request(path, options) {
    const response = await fetch('/api/' + path, { ...options, signal: AbortSignal.timeout(8000) });
    if (!response.ok) {
      const error = new Error('API request failed');
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  async function login(role) {
    if (authenticatedRole === role) return;
    await request('login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, pin: demoPin })
    });
    authenticatedRole = role;
  }

  function scheduleSync(delay = 0) {
    clearTimeout(flushTimer);
    flushTimer = setTimeout(sync, delay);
  }

  function connectEvents() {
    if (stream || !live || state.offline) return;
    stream = new EventSource('/api/events');
    stream.addEventListener('change', () => scheduleSync());
    stream.onopen = () => scheduleSync();
  }

  function applyChanges(slug, payload) {
    const reverse = Object.fromEntries(Object.entries(collections).map(([key, table]) => [table, key]));
    const bucket = state.datasets[slug];
    for (const change of payload.changes) {
      const key = reverse[change.table];
      if (!key) continue;
      const list = bucket[key];
      const index = list.findIndex(row => row._id === change.id);
      const dirty = state.outbox.filter(op => op.slug === slug && op.id === change.id);
      if (change.deleted && !dirty.length) {
        if (index >= 0) list.splice(index, 1);
        continue;
      }
      const row = { ...change.data, _id: change.id, _version: change.version };
      for (const op of dirty) Object.assign(row, op.data);
      if (index >= 0) list[index] = row;
      else if (!change.deleted) list.unshift(row);
    }
    bucket.legs.sort((a,b)=>(a.order??1000)-(b.order??1000));
    state.cursors[slug] = payload.cursor;
    if (slug === missionKey()) baseline = structuredClone(scoped());
  }

  async function sync() {
    if (!state || state.offline || !navigator.onLine) return;
    if (syncing) { requestedSync = true; return; }
    syncing = true;
    const slug = missionKey();
    let batch = [];
    try {
      const started = performance.now();
      await login(state.role);
      const cursor = state.cursors[slug];
      if (cursor === undefined) {
        const payload = await request(`bootstrap?expedition=${slug}`);
        applyChanges(slug, payload);
        for (const op of state.outbox.filter(op => op.slug === slug && op.expectedVersion === 0)) {
          const key = Object.keys(collections).find(key => collections[key] === op.table);
          const row = state.datasets[slug][key]?.find(row => row._id === op.id);
          op.expectedVersion = row?._version || 0;
        }
      }
      live = true;
      const pending = state.outbox.find(op => op.slug === slug);
      if (pending) {
        batch = state.outbox.filter(op => op.slug === slug && op.role === pending.role).slice(0, state.satellite ? 10 : 30);
        batch.forEach(op => { op.inFlight = true; });
        await login(pending.role);
        const result = await request(`sync?expedition=${slug}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ operations: batch.map(({ table, id, data, expectedVersion }) => ({ table, id, data, expectedVersion })) })
        });
        state.outbox = state.outbox.filter(op => !batch.includes(op));
        for (const accepted of result.accepted) {
          for (const op of state.outbox.filter(op => op.id === accepted.id)) op.expectedVersion = accepted.version;
        }
        for (const conflict of result.conflicts) {
          state.conflicts = state.conflicts.filter(item => item.id !== conflict.id);
          state.conflicts.push({ ...conflict, slug });
        }
        if (result.rejected.length) notify('The server denied some changes for this role.');
        await login(state.role);
      }
      const before = state.datasets[slug].incidents.map(i => i._id);
      const full = authenticatedRole !== state.lastPullRole || batch.length && !state.cursors[slug];
      const payload = await request(`changes?expedition=${slug}&since=${full ? '0' : state.cursors[slug]}`);
      applyChanges(slug, payload);
      state.lastPullRole = authenticatedRole;
      lastLatency = performance.now() - started;
      retry = 1000;
      if (payload.changes.length && slug === missionKey() && !$('#modal').open && !['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName)) render();
      if (slug === missionKey() && state.incidents.some(i => i.sos && !before.includes(i._id))) announceSOS();
      connectEvents();
      if (state.outbox.some(op => op.slug === slug)) requestedSync = true;
    } catch (error) {
      if (error.status === 401) authenticatedRole = null;
      live = false;
      stream?.close();
      stream = null;
      scheduleSync(retry + Math.random() * 500);
      retry = Math.min(retry * 2, 60000);
    } finally {
      batch.forEach(op => { delete op.inFlight; });
      await storeSync();
      renderHeader();
      syncing = false;
      if (requestedSync) { requestedSync = false; if (live) scheduleSync(); }
    }
  }

  async function switchExpedition(mission) {
    state.datasets[missionKey()] = scoped();
    state.mission = mission;
    Object.assign(state, state.datasets[missionKey()]);
    baseline = structuredClone(scoped());
    await storeSync();
    renderHeader();
    render();
    scheduleSync();
  }

  function reviewConflicts() {
    const items = state.conflicts.filter(c => c.slug === missionKey());
    modal('Review conflicts', items.length ? items.map((item, index) =>
      `<div class="inventory-card"><b>${esc(item.remote.name || item.table)}</b><p>Mine: ${esc(JSON.stringify(item.local))}</p>
       <p>Theirs: ${esc(JSON.stringify(Object.fromEntries(Object.keys(item.local).map(key => [key, item.remote[key]]))))}</p>
       <button class="button" type="button" data-mine="${index}">KEEP MINE</button>
       <button class="button secondary" type="button" data-theirs="${index}">KEEP THEIRS</button></div>`).join('') : '<p>No conflicts for this expedition.</p>');
    $('[data-mine],[data-theirs]', $('#modal')).forEach(button => {
      button.onclick = async () => {
        const item = items[Number(button.dataset.mine ?? button.dataset.theirs)];
        state.conflicts = state.conflicts.filter(entry => entry !== item);
        if (button.dataset.mine !== undefined) state.outbox.push({
          slug: item.slug, table: item.table, id: item.id, data: item.local, expectedVersion: item.version, role: state.role
        });
        await storeSync();
        renderHeader();
        reviewConflicts();
        scheduleSync();
      };
    });
  }

  start();
  setInterval(tickFieldLog, 1000);
})();
