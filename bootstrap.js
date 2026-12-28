let owner=''
function account(login){
 if(!/^[a-z0-9][a-z0-9-]{0,38}$/i.test(login||''))throw Error('Invalid GitHub user.')
 owner=login.toLowerCase()
}
function repoURL(){
 if(!owner)throw Error('Connect GitHub first.')
 return 'https://api.github.com/repos/'+owner+'/'
}
async function api(token,path='',method='GET',body){
 if(!token)throw Error('Connect GitHub first.')
 let r=await fetch(repoURL()+'sho-research-log'+path,{method,headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'},credentials:'omit',cache:'no-store',redirect:'error',body:body?JSON.stringify(body):undefined})
 if(!r.ok){
  if(r.status===404&&method==='GET'&&path.startsWith('/contents/'))return null
  throw Error('GitHub '+r.status+' · '+(r.status===409?'Reload and try again.':'Check access to sho-research-log and Contents permissions.'))
 }
 return r.json()
}
async function verify(t){
 let r=await api(t)
 if(r.private!==true||r.full_name.toLowerCase()!==owner+'/sho-research-log'||r.owner.login.toLowerCase()!==owner)throw Error('Private repository check failed.')
}
function route(id){
 if(!/^[0-9a-f]{64}$/.test(id))throw Error('Invalid paper ID')
 return '/contents/papers/'+id+'.json'
}
async function readRemote(t,id){
 let file=await api(t,route(id))
 if(!file)return {data:{days:{}}}
 if(!file.content)throw Error('Cannot read existing record. Kept it unchanged.')
 let data=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(file.content),x=>x.charCodeAt(0))))
 if(data.id!==id||!data.days)throw Error('Unexpected record. Kept it unchanged.')
 return {data,sha:file.sha}
}
async function writeRemote(t,id,data,sha){
 let bytes=new TextEncoder().encode(JSON.stringify(data))
 if(bytes.length>950000)throw Error('Record too large. Shorten notes before syncing.')
 let content=btoa(Array.from(bytes,v=>String.fromCharCode(v)).join(''))
 await verify(t)
 return api(t,route(id),'PUT',{message:'Update private reading record',sha,content})
}
function localDay(){let d=new Date();return [d.getFullYear(),String(1+d.getMonth()).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function citations(str){
 let clean=str.trim().replace(/[–—−]/g,'-').replace(/\]\s*\[/g,',').replace(/[\[\]\s]/g,'')
 if(!/^\d{1,4}(-\d{1,4})?([,;]\d{1,4}(-\d{1,4})?)*$/.test(clean))throw Error('Enter 1-9 or 1, 7, 12.')
 let out=new Set()
 for(let part of clean.split(/[,;]/)){
  let [a,b=a]=part.split('-').map(Number)
  if(!a||b<a||b-a>299)throw Error('Use ascending numbers, up to 300 per group.')
  for(let n=a;n<=b;n++)out.add(n)
 }
 if(out.size>300)throw Error('Max 300 references per group.')
 return [...out].sort((a,b)=>a-b)
}
const fields={first:'First author',main:'Other lead authors',pi:'PI / senior author',title:'Title',journal:'Journal',year:'Year',material:'Material',technique:'Technique',conditions:'Conditions'}
function graphData(p){
 return {numbers:Object.keys(p.refs).map(Number),groups:p.marks.filter(a=>a.nums.length).map(a=>({nums:a.nums,page:a.page,color:a.color,text:a.text,label:a.label}))}
}
function drawGraph(doc,box,map,go){
 box.replaceChildren()
 let el=(tag,parent,txt='')=>{let e=doc.createElementNS('http://www.w3.org/1999/xhtml',tag);e.textContent=txt;parent.append(e);return e}
 let info=el('p',box,'Select a reference to see which passages link it to others. Each line means the two numbers were marked together.')
 if(!map.numbers.length){info.textContent='Add a reference or citation group first.';return}
 let svg=(tag,parent,att)=>{let e=doc.createElementNS('http://www.w3.org/2000/svg',tag);for(let k in att)e.setAttribute(k,att[k]);parent.append(e);return e}
 let canvas=svg('svg',box,{viewBox:'0 0 680 430',width:'100%'});canvas.style.cssText='display:block;max-height:52vh;background:#101f31;border-radius:12px'
 let sel=el('select',box);sel.setAttribute('aria-label','Focus reference')
 for(let n of [0,...map.numbers])el('option',sel,n?'Focus ['+n+']':'All references').value=n
 let detail=el('div',box)
 function paint(){
  canvas.replaceChildren();detail.replaceChildren()
  let focus=+sel.value,groups=map.groups.filter(g=>!focus||g.nums.includes(focus))
  let ids=focus?[...new Set([focus,...groups.flatMap(g=>g.nums)])]:map.numbers
  let show=ids.slice(0,56),pos=new Map(),edges=new Map()
  show.forEach((n,i)=>{
   let a=2*Math.PI*i/show.length-Math.PI/2
   pos.set(n,focus&&i===0?[340,215]:[340+300*Math.cos(a),215+185*Math.sin(a)])
  })
  for(let g of groups){
   let nums=g.nums.filter(n=>pos.has(n))
   for(let a of nums)for(let b of nums)if(a<b&&(!focus||a===focus||b===focus)){
    let k=a+'-'+b,o=edges.get(k)||{a,b,count:0,color:g.color};o.count++;edges.set(k,o)
   }
   let row=el('p',detail),label='p. '+g.page+' · '+g.label
   if(go)el('button',row,label).onclick=()=>go(g.page);else el('strong',row,label)
   row.append(doc.createTextNode('  '+g.text))
  }
  for(let {a,b,count,color} of edges.values()){
   let [x1,y1]=pos.get(a),[x2,y2]=pos.get(b)
   let l=svg('line',canvas,{x1,y1,x2,y2,stroke:/^#[a-f0-9]{6}$/i.test(color)?color:'#82d3dd','stroke-opacity':focus?0.9:0.45,'stroke-width':Math.min(6,1+count)})
   svg('title',l,{}).textContent=count+' shared passage(s)'
  }
  for(let [n,[x,y]] of pos){
   let g=svg('g',canvas,{cursor:'pointer'});svg('circle',g,{cx:x,cy:y,r:show.length>36?11:16,fill:n===focus?'#f9bf68':'#caede6'})
   svg('text',g,{x,y:y+4,'font-size':n>99?9:12,'text-anchor':'middle',fill:'#0e2531'}).textContent=n
   g.onclick=()=>{sel.value=n===focus?0:n;paint()}
  }
  if(ids.length>56)el('p',detail,'Showing 56 of '+ids.length+'. Choose any number from the menu to focus.')
  if(!groups.length)el('p',detail,'No marked passages for this selection.')
 }
 sel.onchange=paint;paint()
}
function publicPath(id){return '/contents/_reviews/sho-'+route(id).split('/').pop().replace('.json','.html')}
async function site(t,id,method='GET',body){
 let response=await fetch(repoURL()+owner+'.github.io'+publicPath(id),{
  method,headers:{Authorization:'Bearer '+t,Accept:'application/vnd.github+json','Content-Type':'application/json'},
  credentials:'omit',cache:'no-store',redirect:'error',body:body?JSON.stringify(body):undefined})
 if(response.status===404&&method==='GET')return null
 if(!response.ok)throw Error('Homepage returned '+response.status+'. Check Contents write access or refresh the review.')
 let file=await response.json()
 if(method==='GET'&&(!file.content||!atob(file.content).startsWith('---\nlayout: review\nsho_id: '+id+'\n')))throw Error('This path contains a different file. No changes made.')
 return file
}
async function unpublish(t,id){
 let file=await site(t,id)
 if(!file)throw Error('No matching public review found. Check GitHub access.')
 await site(t,id,'DELETE',{sha:file.sha,message:'Unpublish SHO review'})
}
function escapeHTML(s){return String(s).replace(/[&<>"'{}]/g,c=>'&#'+c.charCodeAt(0)+';')}
// ---- Public review (1.1): figures, AI key findings, AI themes + your groups, combined link map, read next
const THEME_COLORS=['#69c2b7','#f2a65a','#8fb8f0','#e07a9a','#b9d36a','#c9a0f0','#f0d36a','#7fd6e8','#f08a6a','#a8b4c4']
const refTag=nums=>nums.map(n=>'['+n+']').join(' ')
function memoTitle(a){let t=String(a.text||'').trim().split(/\n/)[0].trim();return t||('Linked on p. '+a.page)}
function refLabel(p,n){let r=p.refs?.[n]||{};return (r.title||String(r.raw||'').replace(/^\[?\d+\]?\.?\s*/,'')).slice(0,90).trim()}
function draftText(p){
 let out=[],ai=p.ai||{}
 if(String(p.summary||'').trim())out.push(String(p.summary).trim(),'')
 if(ai.keyFindings?.length){out.push('## Key findings');for(let k of ai.keyFindings)out.push('- '+k);out.push('')}
 let groups=[]
 for(let t of ai.themes||[])groups.push(t.title+' '+refTag(t.refs)+' '+(t.summary||'')+' (AI)')
 for(let a of (p.marks||[]).filter(a=>a.nums?.length)){
  let rest=String(a.text||'').trim().split(/\n/).slice(1).join(' ').trim()
  groups.push(memoTitle(a)+' '+refTag(a.nums)+(rest?' '+rest:'')+' (mine, p. '+a.page+')')
 }
 if(groups.length){out.push('## Reference annotations (AI generated & by myself)');groups.forEach((g,i)=>out.push((i+1)+'. '+g.replace(/\s+/g,' ').trim()));out.push('')}
 if(ai.readNext?.length||ai.followUps?.length){
  out.push('## Read next')
  for(let r of ai.readNext||[])out.push('- ['+r.ref+'] '+(r.label||refLabel(p,r.ref))+' \u2014 '+r.why)
  for(let f of ai.followUps||[])out.push('- Newer: '+f.title+' ('+f.cite+')'+(f.doi?' https://doi.org/'+f.doi:''))
  out.push('')
 }
 return out.join('\n').trim()
}
function refNumbers(s){
 let out=new Set()
 for(let m of String(s).matchAll(/\[(\d{1,4})(?:\s*[-\u2013]\s*(\d{1,4}))?\]/g)){let a=+m[1],b=+(m[2]||m[1]);if(a&&b>=a&&b-a<300)for(let n=a;n<=b;n++)out.add(n)}
 return [...out].sort((a,b)=>a-b)
}
function parseDraft(text){
 let blocks=[],groups=[],list=null
 for(let raw of String(text||'').split(/\r?\n/)){
  let line=raw.trim()
  if(!line){list=null;continue}
  let h=line.match(/^#{1,3}\s+(.+)$/)
  if(h){blocks.push({type:'h',text:h[1]});list=null;continue}
  let g=line.match(/^(\d+)[.)]\s+(.+)$/)
  if(g&&/\[\d/.test(g[2])){
   let body=g[2],tm=body.match(/\((AI|mine[^)]*)\)\s*$/i),tag=tm?tm[1]:''
   if(tm)body=body.slice(0,tm.index).trim()
   let first=body.search(/\[\d/),end=0
   for(let m of body.matchAll(/\[\d{1,4}(?:\s*[-\u2013]\s*\d{1,4})?\]/g))end=m.index+m[0].length
   let item={n:groups.length+1,title:body.slice(0,first).trim()||('Group '+(groups.length+1)),nums:refNumbers(body),summary:body.slice(end).trim(),mine:/^mine/i.test(tag),tag:tag?(/^ai$/i.test(tag)?'AI':tag.replace(/^mine/i,'Mine')):''}
   groups.push(item);blocks.push({type:'group',item});list=null;continue
  }
  let b=line.match(/^[-*\u2022]\s+(.+)$/)
  if(b){if(!list){list={type:'ul',items:[]};blocks.push(list)}list.items.push(b[1]);continue}
  blocks.push({type:'p',text:line});list=null
 }
 return {blocks,groups}
}
/** Hub-and-cluster SVG: one cell per annotation group, references gathered around the first group they belong to. */
function groupMap(groups){
 groups=(groups||[]).filter(g=>g.nums.length)
 if(!groups.length)return ''
 const K=groups.length,f=v=>(+v).toFixed(1),rr=10,step=21
 let home=new Map()
 groups.forEach((g,i)=>g.nums.forEach(n=>{if(!home.has(n))home.set(n,i)}))
 let size=groups.map(()=>0);for(let i of home.values())size[i]++
 let R=Math.max(...size.map(n=>n?32+step*Math.sqrt(n-1)+rr:24)),cell=Math.ceil(2*R+48)
 const cols=K===1?1:K<=4?2:3,rows=Math.ceil(K/cols),W=cols*cell,H=rows*cell+40
 let hubs=groups.map((g,i)=>{let row=Math.floor(i/cols),inRow=Math.min(cols,K-row*cols),x0=(cols-inRow)*cell/2+(i%cols)*cell,y0=row*cell;return {x0,y0,x:x0+cell/2,y:y0+cell/2+12}})
 let pos=new Map(),count=groups.map(()=>0)
 for(let [n,i] of [...home.entries()].sort((a,b)=>a[0]-b[0])){
  let k=count[i]++,h=hubs[i],ang=k*2.39996+0.6,rad=32+step*Math.sqrt(k)
  pos.set(n,{x:Math.max(h.x0+rr+2,Math.min(h.x0+cell-rr-2,h.x+rad*Math.cos(ang))),y:Math.max(h.y0+34,Math.min(h.y0+cell-rr-2,h.y+rad*Math.sin(ang)))})
 }
 let col=i=>THEME_COLORS[i%THEME_COLORS.length]
 let s='<svg class="sho-map" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Reference link map: each cluster is one annotation group, numbers are references" style="width:100%;height:auto;display:block;border-radius:12px;background:#132f3b">'
 s+='<rect width="'+W+'" height="'+H+'" rx="12" fill="#132f3b"/>'
 for(let h of hubs)s+='<rect x="'+f(h.x0+6)+'" y="'+f(h.y0+6)+'" width="'+(cell-12)+'" height="'+(cell-12)+'" rx="10" fill="#ffffff" fill-opacity=".025"/>'
 groups.forEach((g,i)=>g.nums.forEach(n=>{let p=pos.get(n),h=hubs[i],own=home.get(n)===i
  s+='<line x1="'+f(h.x)+'" y1="'+f(h.y)+'" x2="'+f(p.x)+'" y2="'+f(p.y)+'" stroke="'+col(i)+'" stroke-opacity="'+(own?0.4:0.75)+'" stroke-width="'+(own?1:1.5)+'"'+(own?'':' stroke-dasharray="5 4"')+'/>'}))
 for(let [n,p] of pos){
  s+='<g><title>Reference ['+n+']</title><circle cx="'+f(p.x)+'" cy="'+f(p.y)+'" r="'+rr+'" fill="#cfede7"/>'
  s+='<text x="'+f(p.x)+'" y="'+f(p.y+3.6)+'" text-anchor="middle" font-family="system-ui,sans-serif" font-size="'+(n>99?8.6:10)+'" fill="#132f3b">'+n+'</text></g>'
 }
 groups.forEach((g,i)=>{
  let h=hubs[i],c=col(i),max=Math.floor((cell-28)/7.1),t=(g.mine?'Mine \u00b7 ':'')+g.title
  if(t.length>max)t=t.slice(0,max-1)+'\u2026'
  s+='<g><title>'+escapeHTML(g.n+'. '+g.title)+'</title>'+(g.mine?'<circle cx="'+f(h.x)+'" cy="'+f(h.y)+'" r="17" fill="#132f3b" stroke="'+c+'" stroke-width="3"/>':'<circle cx="'+f(h.x)+'" cy="'+f(h.y)+'" r="17" fill="'+c+'"/>')
  s+='<text x="'+f(h.x)+'" y="'+f(h.y+5)+'" text-anchor="middle" font-family="system-ui,sans-serif" font-size="15" font-weight="700" fill="'+(g.mine?c:'#132f3b')+'">'+g.n+'</text></g>'
  s+='<text x="'+f(h.x0+18)+'" y="'+f(h.y0+28)+'" font-family="system-ui,sans-serif" font-size="13" font-weight="600" fill="'+c+'">'+escapeHTML(t)+'</text>'
 })
 s+='<g font-family="system-ui,sans-serif" font-size="12" fill="#cfe3e0"><circle cx="22" cy="'+(H-20)+'" r="7" fill="#69c2b7"/><text x="35" y="'+(H-16)+'">AI theme</text>'
 s+='<circle cx="118" cy="'+(H-20)+'" r="7" fill="#132f3b" stroke="#f2a65a" stroke-width="2.5"/><text x="131" y="'+(H-16)+'">My group</text>'
 s+='<line x1="212" y1="'+(H-20)+'" x2="240" y2="'+(H-20)+'" stroke="#cfe3e0" stroke-dasharray="5 4"/><text x="246" y="'+(H-16)+'">also in another group</text>'
 s+='<text x="'+(W-14)+'" y="'+(H-16)+'" text-anchor="end">'+pos.size+' references, '+K+' groups</text></g></svg>'
 return s
}
const SHO_CSS='<style>.sho-figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr));gap:1.2rem;margin:1.2em 0 2em}.sho-figs figure{margin:0}.sho-figs img{width:100%;height:auto;border-radius:6px;border:1px solid var(--rule,#d8dce1);background:#fff}.sho-figs figcaption{font-size:.92em;margin-top:.45em;line-height:1.4}.sho-credit{display:block;font-family:var(--sans,system-ui);font-size:.78em;color:var(--muted,#5a6470);margin-top:.2em}.sho-groups{list-style:none;padding:0;margin:.6em 0 1.6em}.sho-groups li{display:grid;grid-template-columns:2rem 1fr;gap:0 .7rem;padding:.85em 0;border-top:1px solid var(--rule,#d8dce1);margin:0}.sho-n{width:1.7rem;height:1.7rem;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-family:var(--sans,system-ui);font-size:.8rem;font-weight:600;color:#132f3b;margin-top:.1em}.sho-n.mine{background:transparent;border:2.5px solid}.sho-tag{font-family:var(--sans,system-ui);font-size:.72rem;padding:.05em .55em;border-radius:1em;border:1px solid var(--rule,#d8dce1);color:var(--muted,#5a6470);margin-left:.5em;vertical-align:.15em;white-space:nowrap}.sho-refs{font-family:var(--sans,system-ui);font-size:.8rem;color:var(--muted,#5a6470);font-variant-numeric:tabular-nums;margin:.2em 0 .3em;line-height:1.6}.sho-ref{white-space:nowrap}.sho-note{font-family:var(--sans,system-ui);font-size:.85rem;color:var(--muted,#5a6470)}.sho-map{margin:.4em 0 1.6em}</style>\n'
function inlineHTML(s){return escapeHTML(s).replace(/\[(\d{1,4})\]/g,'<span class="sho-ref">[$1]</span>').replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1">$1</a>')}
function makePublic(p,text,opts={}){
 const plain=v=>String(v||'').replace(/[<>{}\r\n]/g,' ').replace(/\s+/g,' ').trim()
 let title=plain(p.title),{blocks,groups}=parseDraft(text),paper=plain([p.journal,p.year].filter(Boolean).join(' '))
 // The review layout shows paper, link and authors in its header.
 let out='---\nlayout: review\nsho_id: '+p.id+'\ntitle: '+JSON.stringify(title)+'\ndate: '+localDay()+'\n'
 if(paper)out+='paper: '+JSON.stringify(paper)+'\n'
 if(p.doi&&/^10\.\d{4,9}\/\S+$/.test(p.doi))out+='link: '+JSON.stringify('https://doi.org/'+p.doi)+'\n'
 if(p.authors)out+='authors: '+JSON.stringify(plain(p.authors))+'\n'
 out+='---\n'+SHO_CSS+'<div class="sho-review">'
 let figs=opts.figures||[]
 if(figs.length){
  let credit='From '+[p.authors,[p.journal,p.year].filter(Boolean).join(' ')].filter(Boolean).join(', ')+'.'
  out+='<div class="sho-figs">'+figs.map((g,i)=>'<figure><img src="'+escapeHTML(g.src)+'" alt="'+escapeHTML(g.caption||'Figure '+(i+1))+'" loading="lazy"><figcaption>'+inlineHTML(g.caption||'Figure '+(i+1))+(g.page?' (p. '+Number(g.page)+')':'')+'<span class="sho-credit">'+escapeHTML(credit)+'</span></figcaption></figure>').join('')+'</div>\n'
 }
 let inGroups=false,mapDone=!opts.map
 const map=()=>{if(mapDone)return '';mapDone=true;let svg=groupMap(groups);return svg?'<h2>Reference link map</h2><p class="sho-note">Each hub is one annotation above and each dot is a reference. Filled hubs are AI themes, outlined hubs are my groups, and dashed lines mark references that also belong to another group.</p>'+svg+'\n':''}
 for(let b of blocks){
  if(b.type!=='group'&&inGroups){out+='</ol>\n'+map();inGroups=false}
  if(b.type==='h')out+='<h2>'+inlineHTML(b.text)+'</h2>\n'
  else if(b.type==='p')out+='<p>'+inlineHTML(b.text)+'</p>\n'
  else if(b.type==='ul')out+='<ul>'+b.items.map(x=>'<li>'+inlineHTML(x)+'</li>').join('')+'</ul>\n'
  else{
   if(!inGroups){out+='<ol class="sho-groups">';inGroups=true}
   let g=b.item,c=THEME_COLORS[(g.n-1)%THEME_COLORS.length]
   out+='<li><span class="sho-n'+(g.mine?' mine':'')+'" style="'+(g.mine?'border-color:'+c+';color:'+c:'background:'+c)+'">'+g.n+'</span><div><strong>'+inlineHTML(g.title)+'</strong>'+(g.tag?'<span class="sho-tag">'+escapeHTML(g.tag)+'</span>':'')
   out+='<div class="sho-refs">'+g.nums.map(n=>'<span class="sho-ref">['+n+']</span>').join(' ')+'</div>'+(g.summary?'<div>'+inlineHTML(g.summary)+'</div>':'')+'</div></li>'
  }
 }
 if(inGroups)out+='</ol>\n'
 return out+map()+'</div>\n'
}
// ---- AI (uses the settings and key saved by Paper Annotation SHO)
const AI_ORIGIN='chrome://paper-annotation-sho'
function aiPref(k,d){try{let v=Zotero.Prefs.get('shoa.'+k);return v==null||v===''?d:v}catch(e){return d}}
function aiProvider(){return aiPref('ai.provider','anthropic')}
function aiModel(){let p=aiProvider();return aiPref('ai.model',{anthropic:'claude-sonnet-5-6',openai:'gpt-5-mini',gemini:'gemini-2.5-flash',custom:'llama3.1'}[p]||'')}
function aiKey(p){try{let l=Services.logins.findLogins(AI_ORIGIN,null,'shoa-'+p);if(l?.length)return l[0].password}catch(e){}return aiPref('ai.key.'+p,'')}
async function askKey(w){
 let obj={value:''}
 if(!Services.prompt.promptPassword(w,'AI for SHO reviews','Paste a Claude API key. It is saved in Zotero\u2019s password manager and shared with Paper Annotation SHO.',obj,null,{}))throw Error('No API key. Nothing sent.')
 let key=obj.value.trim();obj.value='';if(!key)throw Error('No API key. Nothing sent.')
 try{let info=Components.classes['@mozilla.org/login-manager/loginInfo;1'].createInstance(Components.interfaces.nsILoginInfo);info.init(AI_ORIGIN,null,'shoa-anthropic','api-key',key,'','');if(Services.logins.addLoginAsync)await Services.logins.addLoginAsync(info);else Services.logins.addLogin(info)}catch(e){Zotero.logError(e)}
 return key
}
async function askAI(system,user,w){
 let p=aiProvider(),key=aiKey(p),model=aiModel(),url,body,headers={'Content-Type':'application/json'}
 if(!key&&p!=='custom'){if(p!=='anthropic')throw Error('Add your '+p+' key in Paper Annotation SHO settings.');key=await askKey(w)}
 if(p==='anthropic'){
  url='https://api.anthropic.com/v1/messages';Object.assign(headers,{'x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'})
  body={model,max_tokens:16000,system,messages:[{role:'user',content:user}],output_config:{effort:'medium'}}
 }else if(p==='gemini'){
  url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent';headers['x-goog-api-key']=key
  body={systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:user}]}],generationConfig:{responseMimeType:'application/json'}}
 }else{
  url=(p==='custom'?aiPref('ai.baseURL','http://localhost:11434/v1'):'https://api.openai.com/v1').replace(/\/+$/,'')+'/chat/completions';if(key)headers.Authorization='Bearer '+key
  body={model,messages:[{role:'system',content:system},{role:'user',content:user}]};if(p==='openai')body.response_format={type:'json_object'}
 }
 const send=()=>fetch(url,{method:'POST',headers,body:JSON.stringify(body),credentials:'omit',cache:'no-store'})
 let r=await send(),data=await r.json().catch(()=>null)
 if(p==='anthropic'&&r.status===400&&body.output_config&&/output_config|effort/i.test(JSON.stringify(data||''))){delete body.output_config;r=await send();data=await r.json().catch(()=>null)}
 if(!r.ok)throw Error('AI request failed: '+(data?.error?.message||('HTTP '+r.status)))
 if(p==='anthropic')return (data.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('')
 if(p==='gemini')return (data.candidates?.[0]?.content?.parts||[]).map(x=>x.text||'').join('')
 return data.choices?.[0]?.message?.content||''
}
async function paperText(pdf,limit){
 let parts=[],len=0
 for(let i=1;i<=pdf.numPages&&len<limit;i++){
  let obj=await pdf.getPage(i),page=obj.wrappedJSObject||obj,content=await page.getTextContent(),items=(content.wrappedJSObject||content).items,s=''
  for(let j=0;j<items.length;j++)s+=(items[j].str||'')+' '
  s=s.replace(/\s+/g,' ').trim();parts.push('[page '+i+'] '+s);len+=s.length
 }
 return parts.join('\n').slice(0,limit)
}
function aiPrompt(p,body){
 let refs=Object.keys(p.refs||{}).map(Number).sort((a,b)=>a-b),max=refs.length?refs[refs.length-1]:0
 let list=refs.map(n=>'['+n+'] '+String(p.refs[n].title||p.refs[n].raw||'').replace(/\s+/g,' ').slice(0,170)).join('\n').slice(0,26000)
 let mine=(p.marks||[]).filter(a=>a.nums?.length).map(a=>'- p. '+a.page+' '+refTag(a.nums)+' '+String(a.text||'').replace(/\s+/g,' ').slice(0,200)).join('\n')
 let system='You are a careful research assistant for an experimental condensed-matter physicist. Read the paper and return ONLY a JSON object, with no prose and no code fences. Never invent references or results.'
 let user=['Researcher focus: '+aiPref('focus','time-resolved ARPES and ultrafast spectroscopy of quantum materials'),
  'Paper: '+p.title+' | '+(p.authors||'')+' | '+[p.journal,p.year].filter(Boolean).join(' ')+(p.doi?' | DOI '+p.doi:''),
  p.abstract?'Abstract: '+String(p.abstract).slice(0,3000):'',
  mine?'The researcher already linked these references on these pages (do not copy them as themes):\n'+mine:'',
  '','Return JSON with exactly these keys:',
  '{"key_findings": ["3 to 5 sentences, max 30 words each, the main results or conclusions; cite figure numbers like (Fig. 2) when the text supports it"],',
  ' "themes": [{"title": "max 8 words", "refs": [reference numbers as integers], "summary": "one sentence, max 25 words, no brackets"}],',
  ' "read_next": [{"ref": reference number, "label": "First author et al., Journal Year", "why": "max 20 words, tied to the researcher focus"}]}',
  'themes: 4 to 8 groups that organise the cited references the way the paper uses them. Include every reference that fits; a reference may sit in more than one theme. Order themes as the paper develops its argument.',
  'read_next: the 3 references from this paper most worth reading next for the researcher focus.',
  max?'Use only reference numbers between 1 and '+max+'.':'',
  '','--- PAPER TEXT (citation numbers in brackets) ---',body,'','--- REFERENCE LIST ---',list].filter(x=>x!=='').join('\n')
 return {system,user}
}
function parseAI(text,p){
 let t=String(text||'').trim().replace(/^```(?:json)?/i,'').replace(/```\s*$/,'').trim(),a=t.indexOf('{'),b=t.lastIndexOf('}')
 if(a<0||b<=a)throw Error('The AI reply did not contain JSON.')
 let o=JSON.parse(t.slice(a,b+1)),known=new Set(Object.keys(p.refs||{}).map(Number)),ok=n=>Number.isInteger(n)&&n>0&&(!known.size||known.has(n))
 const clean=s=>String(s||'').replace(/\s+/g,' ').trim()
 return {
  keyFindings:(o.key_findings||[]).map(clean).filter(Boolean).slice(0,6),
  themes:(o.themes||[]).map(x=>({title:clean(x.title).slice(0,80)||'Theme',refs:[...new Set((x.refs||[]).map(Number).filter(ok))].sort((a,b)=>a-b),summary:clean(x.summary).replace(/[\[\]]/g,'').slice(0,240)})).filter(x=>x.refs.length).slice(0,10),
  readNext:(o.read_next||[]).map(x=>({ref:+x.ref,label:clean(x.label).slice(0,90),why:clean(x.why).slice(0,200)})).filter(x=>ok(x.ref)).slice(0,5)
 }
}
async function followUps(doi){
 if(!doi)return []
 try{
  let w=await (await fetch('https://api.openalex.org/works/doi:'+encodeURI(doi)+'?select=id',{credentials:'omit'})).json(),id=String(w.id||'').split('/').pop()
  if(!id)return []
  let r=await (await fetch('https://api.openalex.org/works?filter=cites:'+id+'&sort=cited_by_count:desc&per-page=3&select=display_name,publication_year,doi,cited_by_count,authorships,primary_location',{credentials:'omit'})).json()
  return (r.results||[]).map(x=>{let first=String(x.authorships?.[0]?.author?.display_name||'').split(' ').pop(),j=x.primary_location?.source?.display_name||''
   return {title:String(x.display_name||'').replace(/<[^>]+>/g,''),cite:[first?first+' et al.':'',j,x.publication_year,x.cited_by_count+' citations'].filter(Boolean).join(', '),doi:String(x.doi||'').replace(/^https?:\/\/doi\.org\//,'')}})
 }catch(e){Zotero.debug('SHO follow-ups '+e);return []}
}
async function aiDraft(p,pdf,w){
 let body=await paperText(pdf,70000)
 let {system,user}=aiPrompt(p,body)
 let out=parseAI(await askAI(system,user,w),p)
 out.followUps=await followUps(p.doi);out.model=aiModel();out.at=Date.now()
 return out
}
// ---- Figures: Zotero image annotations (Select Area tool) on this PDF
function figureAnns(file){try{return file.getAnnotations().filter(a=>a.annotationType==='image').sort((a,b)=>String(a.annotationSortIndex||'').localeCompare(String(b.annotationSortIndex||'')))}catch(e){return []}}
function annPage(a){try{return +a.annotationPageLabel||JSON.parse(a.annotationPosition).pageIndex+1}catch(e){return 0}}
async function figureBytes(file,a){
 let path;try{path=Zotero.Annotations.getCacheImagePath(a)}catch(e){return null}
 if(!await IOUtils.exists(path)){try{await Zotero.PDFRenderer.renderAttachmentAnnotations(file.id)}catch(e){Zotero.debug('SHO render '+e)}}
 return await IOUtils.exists(path)?IOUtils.read(path):null
}
function b64(bytes){let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(s)}
async function asset(t,rel,bytes){
 let url=repoURL()+owner+'.github.io/contents/'+rel,headers={Authorization:'Bearer '+t,Accept:'application/vnd.github+json','Content-Type':'application/json'}
 let old=await fetch(url,{headers,credentials:'omit',cache:'no-store',redirect:'error'}),sha=old.ok?(await old.json()).sha:undefined
 let r=await fetch(url,{method:'PUT',headers,credentials:'omit',redirect:'error',body:JSON.stringify({message:'Add SHO review figure',content:b64(bytes),sha})})
 if(!r.ok)throw Error('Figure upload failed: GitHub '+r.status+'. Check Contents write access to '+owner+'.github.io.')
}
async function publish(t,p,text,opts={}){
 let figs=[]
 for(let [i,g] of (opts.figures||[]).entries()){let rel='assets/sho/'+p.id.slice(0,16)+'/fig-'+(i+1)+'.png';await asset(t,rel,g.bytes);figs.push({src:'/'+rel,caption:g.caption,page:g.page})}
 let old=await site(t,p.id)
 let bytes=new TextEncoder().encode(makePublic(p,text,{map:opts.map,figures:figs}))
 if(bytes.length>900000)throw Error('Shorten the review before publishing.')
 await site(t,p.id,'PUT',{sha:old?.sha,content:btoa(Array.from(bytes,v=>String.fromCharCode(v)).join('')),message:'Publish SHO review'})
}
let token='',timer,installed=new Map(),sessions=new Map()
const wait=n=>Zotero.Promise.delay(n)
function install(){}
function uninstall(){}
function html(doc,tag,text,cls){
 let e=doc.createElementNS('http://www.w3.org/1999/xhtml',tag)
 if(text)e.textContent=text
 if(cls)e.className=cls
 return e
}
function report(e){Zotero.debug("SHOtest failure "+e+" "+e.stack);Zotero.logError(e);Services.prompt.alert(null,'SHO Reader',String(e.message||e))}
function startup(){
 timer=setInterval(()=>{
 for(let [reader,b] of installed)if(!Zotero.Reader._readers.includes(reader)||!b.isConnected){
  sessions.get(reader)?.close();installed.delete(reader)
 }
 for(let reader of Zotero.Reader._readers){
  if(reader._type!=='pdf'||installed.has(reader))continue
  let doc=reader._iframeWindow?.document,bar=doc?.querySelector('.toolbar .start')
  if(!bar)continue
  let b=html(doc,'button','SHO');b.id='sho-launch';b.title='Open Paper Reader SHO'
  b.style.cssText='background:#12675e;color:white;border:0;border-radius:5px;padding:4px 9px;cursor:pointer;font-weight:bold;min-width:46px'
  b.addEventListener('click',()=>{if(sessions.has(reader))sessions.get(reader).close();else openSHO(reader).catch(e=>{sessions.get(reader)?.close();report(e)})})
  bar.prepend(b);installed.set(reader,b)
 }
 },700)
}
function shutdown(){
 clearInterval(timer);for(let s of sessions.values())s.close()
 for(let b of installed.values())b.remove();installed.clear();token=''
}
async function hash(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('')}
function app(v){return v?._iframeWindow?.PDFViewerApplication}
async function scan(pdf,stop){
 let data={},start=0
 for(let i=pdf.numPages;i>=1&&!stop();i--){
  let obj=await pdf.getPage(i),page=obj.wrappedJSObject||obj,vp=page.getViewport({scale:1}),content=await page.getTextContent(),items=(content.wrappedJSObject||content).items
  let found=0,head=false,cache=[]
  for(let j=0;j<items.length;j++){
   let a=items[j],s=a.str?.trim()||''
   if(/^(references|bibliography|literature cited|works cited)\s*:?$/i.test(s))head=true
   if(!s)continue
   let m=s.match(/^\[\s*(\d{1,4})\s*\]|^(\d{1,3})[.)]\s+(?=[A-Z])/)
   if(!m&&s==='[')m=items.slice(j,j+4).map(t=>t.str).join('').match(/^\[(\d{1,4})\]/)
   if(!m){
    let last=cache.at(-1)
    if(last&&last.raw.length<340)last.raw=(last.raw+' '+s).slice(0,340)
    continue
   }
   let n=+(m[1]||m[2]);if(!n)continue
   let [x,y]=vp.convertToViewportPoint(a.transform[4],a.transform[5])
   cache.push({n,page:i,x:x/vp.width,y:y/vp.height,raw:s.slice(0,340)});found++
  }
  if(head||found>=2||found&&start===i+1){
   for(let a of cache)data[a.n]=a
   start=i
  }
  if(head||cache.some(a=>a.n===1)&&found>=2)break
 }
 return {data,start}
}
async function openSHO(reader){
 let r=reader._internalReader,doc=reader._iframeWindow.document,w=Zotero.getMainWindow()
 let pdf=app(r._primaryView)?.pdfDocument
 if(!pdf)throw Error('Wait for the PDF to load and try again.')
 let file=Zotero.Items.get(reader.itemID),item=file.parentItem||file,doi=(item.getField('DOI')||'').trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi.org\//,'')
 let id=await hash(doi||item.libraryID+'/'+item.key)
 if([...sessions.values()].some(s=>s.id===id))throw Error('This paper is already open in SHO.')
 let path=PathUtils.join(PathUtils.profileDir,'sho-'+id+'.json')
 let p=await IOUtils.exists(path)?await IOUtils.readJSON(path):{id,days:{},refs:{},marks:[],dirty:[],page:1}
 p.title=item.getField('title')||'Untitled paper';p.authors=item.getField('firstCreator')||'';p.doi=doi;p.total=pdf.numPages
 let gf=k=>{try{return item.getField(k)||''}catch(e){return ''}};p.journal=gf('publicationTitle');p.year=(gf('date').match(/\d{4}/)||[''])[0];p.abstract=gf('abstractNote')
 let old=r.splitType,oldSize=r._state.splitSize,dead=false,interval,delay,queue=Promise.resolve(),armed=null,bound=new Map(),busy=false
 let host=html(doc,'div');host.id='sho-desk';host.style.cssText='position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:2147483600;max-width:98vw;width:max-content'
 doc.body.append(host)
 let root=host.attachShadow({mode:'open'})
 root.append(html(doc,'style',`
 :host{color-scheme:light}*{box-sizing:border-box}section{font:14px/1.45 system-ui;color:#142f37;background:#fcfcf9;border-radius:12px;box-shadow:0 6px 30px #00182040;border:1px solid #b8caca;padding:13px;width:min(700px,95vw);max-height:70vh;overflow:auto;margin:0 auto 7px;user-select:text}
 nav{display:flex;align-items:center;gap:4px;padding:7px;background:#142f37;border-radius:10px;box-shadow:0 3px 18px #0003;flex-wrap:wrap;max-width:96vw;color:white;font:13px system-ui}nav span{padding:0 7px;max-width:245px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 button,input,textarea,select{font:inherit;color:#193940;background:white;border:1px solid #b8caca;border-radius:6px;padding:7px 10px;min-width:0}button{cursor:pointer;font-weight:550}button:hover{background:#d2efe9}nav button{border:0;background:#254650;color:white}nav button:hover,.primary{background:#087367;color:white}.primary:hover{background:#13544e}.danger{color:#ac2929}
 h2{margin:0;font-size:19px}p{margin:7px 0;white-space:pre-wrap;overflow-wrap:anywhere}
 .row{display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin:7px 0}.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
 label{display:block;color:#315760;font-size:13px;margin:4px 0}input[type=checkbox]{display:inline;width:auto;margin-left:10px}input,textarea{display:block;width:100%;font-size:14px;margin-top:3px}input[type=color]{height:34px;padding:3px}textarea{resize:vertical;min-height:74px}pre{font:14px/1.65 system-ui;white-space:pre-wrap;overflow-wrap:anywhere}small{color:#526b70}hr{border:none;border-top:1px solid #dae4e1}
 `))
 function add(parent,tag,text,cls){let e=html(doc,tag,text,cls);parent.append(e);return e}
 let pane=add(root,'section'),bar=add(root,'nav');pane.hidden=true
 function btn(parent,label,fn,cls){
  let e=add(parent,'button',label,cls);e.addEventListener('click',ev=>{ev.stopPropagation();Promise.resolve().then(fn).catch(report)});return e
 }
 let status=add(bar,'span','Finding references…')
 function msg(t){status.textContent=t;status.title=t}
 function field(where,label,value='',type='text',ph=''){
  let wrap=add(where,'label',label),e=add(wrap,type==='area'?'textarea':'input')
  if(type!=='area')e.type=type
  e.value=value||'';e.placeholder=ph;return e
 }
 function hide(){pane.hidden=true;pane.replaceChildren()}
 function screen(title){
  armed=null;pane.replaceChildren();pane.hidden=false;pane.scrollTop=0
  let row=add(pane,'div','','row');add(row,'h2',title).style.flex='1'
  btn(row,'Close',hide);return pane
 }
 for(let k of ['keydown','keyup','keypress','pointerdown','mousedown','wheel'])host.addEventListener(k,e=>e.stopPropagation())
 function save(now=false){
  clearTimeout(delay)
  let task=()=>{let text=JSON.stringify(p);queue=queue.then(()=>IOUtils.writeUTF8(path,text,{tmpPath:path+'.tmp'})).catch(report)}
  if(now)task();else delay=setTimeout(task,400)
 }
 function day(){
  let d=localDay()
  if(!p.dirty.includes(d))p.dirty.push(d)
  return p.days[d]??={pages:[],text:''}
 }
 function progress(){
  let current=app(r._primaryView)?.page
  if(!current||doc.hidden||reader.tabID&&w.Zotero_Tabs?.selectedID&&w.Zotero_Tabs.selectedID!==reader.tabID)return
  if(current!==p.page||!p.days[localDay()]?.pages.includes(current)){
   p.page=current;let log=day();if(!log.pages.includes(current))log.pages.push(current)
   log.last=current;save();if(!armed)msg('p. '+current+' / '+pdf.numPages)
  }
 }
 function clearLayer(d){d?.querySelectorAll('.sho-ink').forEach(e=>e.remove())}
 function close(){
  if(dead)return;dead=true;save(true);clearInterval(interval);sessions.delete(reader)
  for(let [d,fn] of bound)try{d.removeEventListener('pointerdown',fn,true);clearLayer(d)}catch{}
  try{host.remove();if(!old)r.disableSplitView();else if(old==='horizontal')r.toggleHorizontalSplit(true);r.setSplitViewSize(oldSize)}catch{}
 }
 sessions.set(reader,{close,id})
 r.toggleVerticalSplit(true);r.setSplitViewSize('50%')
 function jump(n,right=true){
  if(!(n>=1&&n<=pdf.numPages))throw Error('Enter a valid PDF page number.')
  let viewer=app(right?r._secondaryView:r._primaryView)
  if(!viewer?.pdfDocument)throw Error('Reopen SHO to restore the split.')
  viewer.page=+n
 }
 function styleBox(e,style){e.style.cssText='position:absolute;z-index:40;pointer-events:none;'+style;e.className='sho-ink'}
 function draw(page,right){
  let num=+page.dataset.pageNumber,d=page.ownerDocument
  if(page.querySelector('.sho-ink'))return
  for(let [index,a] of p.marks.entries()){
   let pts=a.points.filter(t=>t.right===right&&t.page===num)
   if(!pts.length)continue
   let layer=html(d,'div');styleBox(layer,'inset:0;overflow:visible');page.append(layer)
   let groups=[]
   for(let pt of pts){let g=groups.find(g=>Math.abs(g[0].x-pt.x)<.23);if(g)g.push(pt);else groups.push([pt])}
   for(let list of groups){
    list.sort((a,b)=>a.y-b.y)
    let low=list[0].y,high=list.at(-1).y,x=Math.max(.008,Math.min(...list.map(t=>t.x))-.027)
    if(a.nums.length){
     let vx=html(d,'div');styleBox(vx,'left:'+x*100+'%;top:'+100*low+'%;height:'+100*(high-low)+'%;min-height:3px;border-left:3px solid '+a.color);layer.append(vx)
     let ticks=a.range&&list.length>1?[list[0],list.at(-1)]:list
     for(let t of ticks){
      let tick=html(d,'div');styleBox(tick,'left:'+x*100+'%;top:'+100*t.y+'%;width:'+100*Math.max(.018,t.x-x)+'%;border-top:3px solid '+a.color);layer.append(tick)
     }
    }
    let note=html(d,'div',(a.nums.length?a.label+'  ':'')+a.text)
    let left=a.nums.length?(x>.32?x-.31:x+.02):list[0].x
    styleBox(note,'left:'+Math.min(.69,Math.max(0,left))*100+'%;top:'+Math.max(0,Math.min(.93,low-(a.nums.length?.034:0)))*100+'%;max-width:30%;padding:4px 7px;background:#fffef3ec;color:'+a.ink+';border-left:3px solid '+a.color+';white-space:pre-wrap;overflow-wrap:anywhere;border-radius:3px;font:'+a.size+'px/1.25 system-ui;pointer-events:auto;cursor:pointer;box-shadow:0 2px 7px #0002')
    note.title='Edit memo';note.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();editor(index)});layer.append(note)
   }
  }
 }
 function redraw(){for(let d of bound.keys())clearLayer(d);tick()}
 function tick(){
  if(dead)return
  progress()
  for(let [v,right] of [[r._primaryView,false],[r._secondaryView,true]]){
   let d=v?._iframeWindow?.document;if(!d?.querySelector('.page'))continue
   if(!bound.has(d)){
    let fn=e=>{
     if(!armed||e.button!==0)return
     let page=e.target.closest('.page');if(!page)return
     e.preventDefault();e.stopImmediatePropagation()
     let rect=page.getBoundingClientRect()
     armed({page:+page.dataset.pageNumber,right,x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height})
    }
    bound.set(d,fn);d.addEventListener('pointerdown',fn,true)
   }
   for(let page of d.querySelectorAll('.page[data-page-number]'))if(Math.abs(+page.dataset.pageNumber-app(v).page)<3)draw(page,right)
  }
 }
 function storeMark(a,index){
  for(let n of a.nums)p.refs[n]??={}
  if(index==null)p.marks.push(a);else p.marks[index]=a
  delete p.map;armed=null;save(true);hide();redraw();msg('Saved · p. '+a.page)
 }
 function editor(index,group=false){
  let orig=p.marks[index];if(orig)group=!!orig.nums.length
  screen(group?'Link references':'Text memo')
  let numbers=group?field(pane,'Reference numbers',orig?.label,'text','[1]–[9]  or  [1], [7], [12]'):null
  let text=field(pane,'Memo',orig?.text,'area','Why does this matter?')
  let line=add(pane,'div','','row'),size=field(line,'Font · px',orig?.size||15,'number'),color=field(line,'Bracket',orig?.color||'#d24b32','color'),ink=field(line,'Text',orig?.ink||'#154f61','color')
  size.min=9;size.max=52;size.style.width='80px'
  function preview(){text.style.fontSize=Math.min(52,Math.max(9,+size.value))+'px';text.style.color=ink.value}
  size.oninput=ink.oninput=preview;preview()
  let row=add(pane,'div','','row')
  function build(){
   let nums=group?citations(numbers.value):[]
   if(!group&&!text.value.trim())throw Error('Enter a memo.')
   return {nums,range:nums.length>1&&nums.at(-1)-nums[0]+1===nums.length,label:numbers?.value||'',text:text.value.trim(),color:color.value,ink:ink.value,size:Math.min(52,Math.max(9,+size.value||15)),page:orig?.page||app(r._primaryView).page,points:[]}
  }
  if(orig)btn(row,'Save changes',()=>{let a=build();if(a.nums.join()!==orig.nums.join())throw Error('Use Place manually or Match references after changing numbers.');a.points=orig.points;storeMark(a,index)},'primary')
  if(group)btn(row,'Match references',()=>{
   let a=build(),missing=a.nums.filter(n=>!p.anchors?.[n])
   if(missing.length)throw Error('Missing '+missing.join(', ')+'. Use Place manually.')
   a.points=a.nums.map(n=>({...p.anchors[n],right:true}));jump(a.points[0].page);storeMark(a,index)
  },'primary')
  btn(row,group?'Place manually':'Place on PDF',()=>{
   let a=build(),targets=a.range?[a.nums[0],a.nums.at(-1)]:a.nums
   let hint=()=>msg(targets.length?'Click beside ['+targets[a.points.length]+']':'Click on either page')
   hide();hint()
   armed=pt=>{
    let n=targets[a.points.length];if(n&&pt.right)(p.anchors??={})[n]={...pt,n}
    a.points.push(pt)
    if(a.points.length>=targets.length){if(!group)a.page=pt.page;storeMark(a,index)}else hint()
   }
  },group?'':'primary')
  if(orig)btn(row,'Delete',()=>{if(w.confirm('Delete this mark?')){p.marks.splice(index,1);delete p.map;save(true);redraw();hide()}},'danger')
  add(pane,'small',group?'A range uses two endpoints. For separate numbers, click beside each listed entry in ascending order. The current left page is saved as the source.':'Click anywhere on either PDF pane to place the box. Click a saved box to edit it.')
 }
 function references(){
  screen('Reference index')
  let line=add(pane,'div','','row'),pg=field(line,'Bibliography page',p.refPage||pdf.numPages,'number'),number=field(line,'Reference #',1,'number')
  pg.style.width=number.style.width='92px'
  btn(line,'Set right page',()=>{jump(+pg.value);p.refPage=+pg.value;save();hide()})
  btn(line,'Edit reference',()=>editRef(+number.value),'primary')
  add(pane,'p','Check detected entries against the PDF. Author roles and experimental details are yours to record.')
  for(let n of Object.keys(p.refs)){
   let a=p.refs[n],row=add(pane,'div','','row')
   btn(row,'['+n+'] Edit',()=>editRef(+n))
   if(p.anchors[n])btn(row,'p. '+p.anchors[n].page,()=>{jump(p.anchors[n].page);hide()})
   let txt=add(row,'span',a.title||a.raw||'Add details');txt.style.flex=1
  }
 }
 function editRef(n){
  if(!Number.isInteger(n)||n<1||n>9999)throw Error('Choose a reference number between 1 and 9999.')
  let a=p.refs[n]||{};screen('Reference ['+n+']')
  if(a.raw)add(pane,'p',a.raw)
  let grid=add(pane,'div','','grid'),inputs={}
  for(let [k,name] of Object.entries(fields))inputs[k]=field(grid,name,a[k],'text',({material:'Bi2212-OP78',technique:'Time-resolved ARPES',conditions:'10 K, 70 meV pump'})[k]||'')
  let row=add(pane,'div','','row')
  btn(row,'Save reference',()=>{for(let k in inputs)a[k]=inputs[k].value.trim();p.refs[n]=a;delete p.map;save(true);references()},'primary')
  btn(row,'Back',references)
  btn(row,'Delete entry',()=>{if(p.marks.some(a=>a.nums.includes(n)))throw Error('Remove linked marks first.');if(w.confirm('Delete this reference entry?')){delete p.refs[n];delete p.map;save(true);references()}},'danger')
 }
 function marks(){
  screen('Passage notes')
  if(!p.marks.length)add(pane,'p','Use Text or Link to place your first note.')
  p.marks.forEach((a,i)=>{
   let row=add(pane,'div','','row');btn(row,'Edit',()=>editor(i))
   btn(row,'p. '+a.page,()=>{jump(a.page,!a.nums.length&&a.points[0].right);if(a.nums.length&&a.points[0].right)jump(a.points[0].page);hide()})
   let t=add(row,'span',a.label+'  '+a.text);t.style.cssText='flex:1;overflow-wrap:anywhere;color:'+a.ink
  })
 }
 function mapScreen(){
  screen('Reference map')
  btn(pane,'Generate map',()=>{p.map=graphData(p);save(true);mapScreen()},'primary')
  if(p.map)drawGraph(doc,add(pane,'div'),p.map,n=>{jump(n,false);hide()})
  else add(pane,'p','Build a co-citation map from your marked groups. Thicker lines indicate repeated pairings.')
 }
 async function connect(){
  let obj={value:''}
  if(!Services.prompt.promptPassword(w,'Private research log','GitHub fine-grained token for sho-research-log and your GitHub Pages repository · Contents read and write. Kept in memory until disconnect or exit.',obj,null,{}))return false
  const secret=obj.value.trim();obj.value=''
  let user=await fetch('https://api.github.com/user',{headers:{Authorization:'Bearer '+secret},credentials:'omit',cache:'no-store',redirect:'error'})
  if(!user.ok)throw Error('GitHub sign-in failed. Check your token.')
  const login=(await user.json()).login
  if(!w.confirm('Connect to '+login+'/sho-research-log for private records and '+login+'/'+login+'.github.io for public reviews?'))return false
  if(owner&&owner!==login.toLowerCase())throw Error('Restart Zotero before changing GitHub accounts.')
  account(login)
  await verify(secret);token=secret;return true
 }
 async function sync(final){
  if(busy)throw Error('A sync is already in progress.')
  busy=true
  try{
   if(!token&&!await connect())return 'Saved locally · connect to upload'
   let {data,sha}=await readRemote(token,id)
   data.id=id;data.title=p.title;data.authors=p.authors;data.doi=p.doi;data.total=p.total;data.updated=new Date().toISOString()
   let sent={}
   for(let key of p.dirty){
    let d=p.days[key];if(!d)continue
    sent[key]=JSON.stringify(d)
    data.days[key]={...d,text:d.edited?d.text:(data.days[key]?.text??d.text),pages:[...new Set([...(data.days[key]?.pages||[]),...d.pages])].sort((a,b)=>a-b)}
   }
   if(final){data.review=p.review;data.map=p.map||null;data.memos=p.marks.map(({page,label,text})=>({page,label,text}))}
   await writeRemote(token,id,data,sha)
   p.dirty=p.dirty.filter(k=>sent[k]!==JSON.stringify(p.days[k]))
   for(let k of Object.keys(sent))if(!p.dirty.includes(k)&&p.days[k]){p.days[k].edited=false;p.days[k].text=data.days[k].text}
   save(true)
   return 'Synced to private log'
  }finally{busy=false}
 }
 function review(){
  screen('Review & daily log')
  let key=localDay(),log=day()
  log.last=app(r._primaryView).page
  add(pane,'small',key+' · '+log.pages.length+' pages visited today · current page '+log.last+' of '+pdf.numPages)
  let daily=field(pane,'Private research log',log.text,'area','What changed in my understanding today?')
  daily.oninput=()=>{log.text=daily.value;log.edited=true;if(!p.dirty.includes(key))p.dirty.push(key);save()}
  let summary=field(pane,'Review summary',p.summary,'area','Question, evidence, limitations and next steps')
  let aiRow=add(pane,'div','','row'),aiInfo=add(pane,'small',p.ai?.at?'AI draft by '+p.ai.model+', '+new Date(p.ai.at).toLocaleString()+'. Edit the preview below before publishing.':'The AI reads this paper and drafts key findings, reference themes and what to read next. It uses the AI settings of Paper Annotation SHO (one request, usually a few cents).')
  btn(aiRow,p.ai?'Regenerate AI draft':'Generate AI draft',async()=>{
   if(customized&&!w.confirm('Replace your edited preview with a new draft?'))return
   aiInfo.textContent='Reading the paper and asking '+aiModel()+'\u2026 this can take a minute.'
   try{p.ai=await aiDraft(p,pdf,w);save(true);rebuild();aiInfo.textContent='AI draft by '+p.ai.model+'. Edit the preview below before publishing.'}catch(e){aiInfo.textContent=String(e.message||e)}
  },'primary')
  let figHead=add(pane,'div','','row');add(figHead,'strong','Figures').style.flex='1';btn(figHead,'Refresh figures',()=>paintFigures())
  let figList=add(pane,'div')
  function paintFigures(){
   figList.replaceChildren();p.figures=p.figures||{}
   let anns=figureAnns(file)
   if(!anns.length){add(figList,'small','To add a figure, draw a box around it with Zotero\u2019s Select Area tool, then click Refresh figures. The annotation comment becomes the caption.');return}
   for(let a of anns){
    let f=p.figures[a.key]??={on:true,caption:a.annotationComment||''},row=add(figList,'div','','row')
    let box=add(row,'input');box.type='checkbox';box.checked=f.on;box.onchange=()=>{f.on=box.checked;save()}
    add(row,'span','p. '+annPage(a))
    let cap=add(row,'input');cap.value=f.caption;cap.placeholder='Caption';cap.style.flex='1';cap.oninput=()=>{f.caption=cap.value;save()}
   }
  }
  paintFigures()
  let withMap=field(pane,'Include reference link map (AI themes and my groups)','','checkbox');withMap.checked=p.withMap!==false
  add(pane,'small','Only the title, the text below, the selected figures and the map are public. Daily entries stay private. The map is drawn from the numbered annotation lines, so edits there change it.')
  let preview=field(pane,'Public review preview \u00b7 edit before publishing','','area')
  preview.style.minHeight='220px'
  let mapBox=add(pane,'div'),mapT
  function paintMap(){
   mapBox.replaceChildren();if(!withMap.checked)return
   let svg=groupMap(parseDraft(preview.value).groups);if(!svg)return
   try{let d=new doc.defaultView.DOMParser().parseFromString(svg,'image/svg+xml').documentElement;mapBox.append(doc.importNode(d,true))}catch(e){Zotero.debug('SHO map preview '+e)}
  }
  withMap.onchange=()=>{p.withMap=withMap.checked;save();paintMap()}
  function refresh(){preview.value=draftText(p);paintMap()}
  let customized=p.publicDraft!==undefined
  if(customized)preview.value=p.publicDraft;else refresh()
  paintMap()
  preview.oninput=()=>{customized=true;p.publicDraft=preview.value;save();clearTimeout(mapT);mapT=setTimeout(paintMap,400)}
  function rebuild(){customized=false;delete p.publicDraft;refresh();save()}
  summary.oninput=()=>{p.summary=summary.value;if(!customized)refresh();save()}
  btn(pane,'Rebuild preview from summary, AI draft and my groups',()=>{if(!customized||w.confirm('Replace your edited preview?'))rebuild()})
  add(pane,'small','An edited preview is saved separately. Rebuild to pick up a new AI draft or new linked groups.')
  let row=add(pane,'div','','row'),result=add(pane,'p')
  async function submit(final){
   if(busy)return
   let text=preview.value.trim()
   if(final&&!text){result.textContent='Write a summary or generate the AI draft first.';return}
   save(true)
   if(!token&&!await connect()){result.textContent='Saved locally. Nothing uploaded.';return}
   result.textContent='Syncing private log…'
   try{
    if(final){p.review=text;save(true)}
    result.textContent=await sync(final)
    if(final){
     busy=true;result.textContent='Private copy saved. Preparing figures…'
     let figs=[],missing=0
     for(let a of figureAnns(file)){let f=p.figures?.[a.key];if(!f?.on)continue;let bytes=await figureBytes(file,a);if(bytes)figs.push({bytes,caption:f.caption,page:annPage(a)});else missing++}
     result.textContent='Publishing review'+(figs.length?' with '+figs.length+' figure(s)':'')+'…'
     await publish(token,p,text,{map:withMap.checked,figures:figs})
     if(missing)result.textContent='Published, but '+missing+' figure image(s) were not rendered yet. Open them once in the PDF and publish again.'
     if(!missing)result.textContent='Published. GitHub Pages may take a few minutes to rebuild.'
     btn(row,'View review',()=>Zotero.launchURL('https://'+owner+'.github.io/reviews/sho-'+id+'/'))
    }
   }catch(e){result.textContent='Local draft saved. '+e.message+' Retry when connected.'}finally{busy=false}
  }
  btn(row,'Generate & publish publicly',()=>submit(true),'primary')
  btn(row,'Sync private log',()=>submit(false))
  btn(row,token?'Disconnect':'Connect GitHub',async()=>{if(token)token='';else await connect();review()})
  btn(row,'Open private panel',()=>{if(!owner)throw Error('Connect GitHub first.');Zotero.launchURL('https://'+owner+'.github.io/research-log/')})
  btn(row,'Unpublish',async()=>{
   if(!w.confirm('Remove this public review from the live site? Its Git history and private notes will remain.'))return
   if(!token&&!await connect())return
   await unpublish(token,id);result.textContent='Removed from the homepage repository.'
  },'danger')
  btn(row,'Delete local review',()=>{if(w.confirm('Clear the local generated review, preview and summary? Annotations and GitHub records stay intact.')){delete p.review;delete p.summary;delete p.publicDraft;save(true);review()}},'danger')
  for(let dayKey of Object.keys(p.days).sort().reverse()){
   let row=add(pane,'div','','row');add(row,'small',dayKey+' · '+p.days[dayKey].pages.length+' pages')
   btn(row,'Delete local entry',()=>{if(w.confirm('Remove this local entry? Delete synced copies in the private panel.')){delete p.days[dayKey];p.dirty=p.dirty.filter(d=>d!==dayKey);save(true);review()}},'danger')
   add(pane,'p',p.days[dayKey].text)
  }
 }
 for(let [name,fn] of [['Text',()=>editor()],['Link',()=>editor(undefined,true)],['Notes',marks],['References',references],['Map',mapScreen],['Review',review],['×',()=>{if(armed){armed=null;msg('Placement cancelled')}else close()}]])btn(bar,name,fn)
 interval=setInterval(tick,500)
 for(let i=0;i<90&&!app(r._secondaryView)?.pdfDocument;i++)await wait(100)
 if(dead)return
 let info=p.anchors&&Object.keys(p.anchors).length?null:await scan(pdf,()=>dead).catch(e=>{Zotero.debug('SHOscan '+e+' '+e.stack);return {data:{},start:0}})
 if(dead)return
 if(info){
  p.anchors={...info.data,...p.anchors}
  for(let [n,a] of Object.entries(p.anchors))p.refs[n]??={raw:a.raw}
  p.refPage=p.refPage||info.start||pdf.numPages
 }
 await wait(300);if(dead)return
 jump(p.refPage||pdf.numPages);msg(Object.keys(p.anchors).length+' refs · p. '+p.refPage);tick();save()
}
