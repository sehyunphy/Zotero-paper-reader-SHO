const XHTML='http://www.w3.org/1999/xhtml',SVGNS='http://www.w3.org/2000/svg'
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

// ---------- reference numbers ----------
function citations(str){
 let clean=String(str).trim().replace(/[–—−~〜]/g,'-').replace(/\]\s*\[/g,',').replace(/[\[\]\s]/g,'')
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
// "[1]-[5] memo", "[1], [4], [8] memo", "1-5 memo"
function parseGroup(input){
 let s=String(input||'').trim()
 let m=s.match(/^([\[\]\d\s,;\-–—−~〜]*\])\s*[:：\-–—]?\s*([\s\S]*)$/)||s.match(/^(\d{1,4}(?:\s*[-–—−~〜,;]\s*\d{1,4})*)(?:\s+|$)([\s\S]*)$/)
 if(!m||!/\d/.test(m[1]))throw Error('Start with reference numbers, like [1]-[5] or [1], [4], [8].')
 let nums=citations(m[1])
 let range=/\d\s*\]?\s*[-–—−~〜]\s*\[?\s*\d/.test(m[1])&&nums.length>1&&nums.at(-1)-nums[0]+1===nums.length
 return {nums,range,memo:m[2].trim()}
}
function fmtNums(nums,range){
 if(!nums?.length)return ''
 if(range&&nums.length>1)return '['+nums[0]+']–['+nums.at(-1)+']'
 return '['+nums.join('], [')+']'
}
function textCites(text){
 let out=new Set()
 for(let m of String(text||'').matchAll(/\[([^\[\]]{1,80})\]/g)){
  if(!/^[\d\s,;–—−~\-]+$/.test(m[1]))continue
  try{for(let n of citations(m[1]))out.add(n)}catch{}
  if(out.size>60)break
 }
 return [...out].sort((a,b)=>a-b)
}
function cleanRaw(s){return String(s||'').replace(/^\s*(?:\[\s*\d{1,4}\s*\]|\(\s*\d{1,4}\s*\)|\d{1,4}\s*[.)])\s*/,'').replace(/\s+/g,' ').trim()}

// ---------- intuitive math: B_1g, k^2, alpha, Delta_0, ->, <= ----------
const GREEK={alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',varepsilon:'ε',zeta:'ζ',eta:'η',theta:'θ',vartheta:'ϑ',iota:'ι',kappa:'κ',lambda:'λ',mu:'μ',nu:'ν',xi:'ξ',omicron:'ο',pi:'π',rho:'ρ',sigma:'σ',tau:'τ',upsilon:'υ',phi:'φ',varphi:'ϕ',chi:'χ',psi:'ψ',omega:'ω',Gamma:'Γ',Delta:'Δ',Theta:'Θ',Lambda:'Λ',Xi:'Ξ',Pi:'Π',Sigma:'Σ',Upsilon:'Υ',Phi:'Φ',Psi:'Ψ',Omega:'Ω',
 hbar:'ℏ',nabla:'∇',partial:'∂',infty:'∞',inf:'∞',sqrt:'√',pm:'±',mp:'∓',cdot:'·',approx:'≈',propto:'∝',leq:'≤',geq:'≥',neq:'≠',perp:'⊥',parallel:'∥',deg:'°',degree:'°',angstrom:'Å',ell:'ℓ',dagger:'†',langle:'⟨',rangle:'⟩',uparrow:'↑',downarrow:'↓',updownarrow:'↕'}
const GREEK_RE=new RegExp('(?<![A-Za-z])('+Object.keys(GREEK).sort((a,b)=>b.length-a.length).join('|')+')(?![A-Za-z])','g')
const OPS={'<=>':'⇔','<->':'↔','->':'→','<-':'←','=>':'⇒','>=':'≥','<=':'≤','!=':'≠','+-':'±','-+':'∓','~=':'≈','...':'…'}
function symbols(s){
 return String(s).replace(/<=>|<->|->|<-(?!\d)|=>|>=|<=|!=|\+-|-\+(?!\d)|~=|\.\.\./g,m=>OPS[m]).replace(GREEK_RE,m=>GREEK[m]).replace(/(\d)\s*\*\s*(\d)/g,'$1×$2')
}
function scriptArg(s,i,kind){
 let o=s[i],close={'{':'}','(':')'}[o]
 if(close){
  let depth=0
  for(let j=i;j<s.length;j++){if(s[j]===o)depth++;else if(s[j]===close&&!--depth)return [s.slice(i+1,j),j+1]}
  return [null,i]
 }
 let m=s.slice(i).match(kind==='sub'?/^[\p{L}\p{N}′*†]+/u:/^[+\-−]?(?:\d+(?:\.\d+)?|\p{L}+|\*|†|′+)/u)
 return m?[m[0],i+m[0].length]:[null,i]
}
function parseMath(s){
 let out=[],buf='',i=0
 while(i<s.length){
  let c=s[i]
  if((c==='_'||c==='^')&&i>0&&i+1<s.length&&!/\s/.test(s[i+1])){
   let kind=c==='_'?'sub':'sup',[arg,next]=scriptArg(s,i+1,kind)
   if(arg!=null&&arg!==''){if(buf)out.push(buf);buf='';out.push({k:kind,v:parseMath(arg)});i=next;continue}
  }
  buf+=c;i++
 }
 if(buf)out.push(buf)
 return out
}
function fmtMath(doc,s,math=true){
 let frag=doc.createDocumentFragment()
 let put=(parent,parts)=>{for(let x of parts){
  if(typeof x==='string')parent.append(doc.createTextNode(x))
  else{let e=doc.createElementNS(XHTML,x.k);e.style.cssText='font-size:72%;line-height:0';put(e,x.v);parent.append(e)}
 }}
 put(frag,math?parseMath(symbols(s)):[String(s)])
 return frag
}
const SUP={'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','+':'⁺','-':'⁻','−':'⁻','=':'⁼','(':'⁽',')':'⁾','n':'ⁿ','i':'ⁱ'}
const SUB={'0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉','+':'₊','-':'₋','=':'₌','(':'₍',')':'₎','a':'ₐ','e':'ₑ','o':'ₒ','x':'ₓ','h':'ₕ','k':'ₖ','l':'ₗ','m':'ₘ','n':'ₙ','p':'ₚ','s':'ₛ','t':'ₜ','i':'ᵢ','j':'ⱼ','r':'ᵣ','u':'ᵤ','v':'ᵥ'}
function plainMath(s,math=true){
 if(!math)return String(s||'')
 let flat=parts=>parts.map(x=>typeof x==='string'?x:[...flat(x.v)].map(ch=>(x.k==='sup'?SUP:SUB)[ch]||ch).join('')).join('')
 return flat(parseMath(symbols(s||'')))
}

// ---------- review text ----------
const fields={first:'First author',main:'Other lead authors',pi:'PI / senior author',title:'Title',journal:'Journal',year:'Year',material:'Material',technique:'Technique',conditions:'Conditions'}
function summarize(p,include=true){
 let rows=[p.authors,p.doi,p.summary].filter(Boolean)
 if(!include||!Object.keys(p.refs).length)return rows.join('\n\n')
 rows.push('', 'REFERENCE INDEX')
 for(let n of Object.keys(p.refs).sort((a,b)=>a-b)){
  let r=p.refs[n]
  rows.push('['+n+'] '+(r.title||cleanRaw(r.raw)||'—'))
  for(let [key,name] of Object.entries(fields))if(key!=='title'&&r[key])rows.push('    '+name+' · '+r[key])
 }
 return rows.filter(x=>x!=null).join('\n')
}
function kindOf(a){return a.kind||(a.nums?.length?'link':'text')}
function graphData(p){
 return {numbers:Object.keys(p.refs).map(Number),groups:p.marks.filter(a=>kindOf(a)==='link'&&a.nums.length).map(a=>({nums:a.nums,page:a.page,color:a.color,text:a.text,label:a.label}))}
}
const REL={
 builds_on:['Builds on','#e8912d',true,'builds on'],
 theory_for:['Theory for','#c9a400',true,'gives theory for'],
 reviews:['Reviews','#8a96a3',true,'reviews'],
 same_method:['Same method','#3d8bd9',false,'uses the same method as'],
 same_system:['Same system','#9b59d0',false,'studies the same system as'],
 supports:['Supports','#2e9e5b',false,'agrees with'],
 contrasts:['Contrasts','#d64545',false,'contrasts with']}
const CLUSTER=['#8fd3c7','#f7b7a3','#b9c6f2','#f3d98b','#cfb3e8','#a8d8a0','#f2a7c3','#d5d5d5']
const PALETTE=['#d24b32','#2f7fd1','#1f9d6b','#a24fc7','#e08a00','#0b8fa3','#c2185b','#6b7f12']
function hex(c,d){return /^#[0-9a-f]{6}$/i.test(c||'')?c:d}

// ---------- map drawing (Zotero panel) ----------
function drawGraph(doc,box,data,opts={}){
 let st=opts.state||{}
 box.replaceChildren()
 let el=(tag,parent,txt='',cls)=>{let e=doc.createElementNS(XHTML,tag);if(txt)e.textContent=txt;if(cls)e.className=cls;parent.append(e);return e}
 let sv=(tag,parent,att)=>{let e=doc.createElementNS(SVGNS,tag);for(let k in att)e.setAttribute(k,att[k]);parent.append(e);return e}
 let ai=data.ai&&(data.ai.relations?.length||data.ai.clusters?.length)?data.ai:null
 if(!data.numbers.length){el('p',box,'Add references first. Open References to check what was detected.');return}
 let ctr=el('div',box,'','row')
 let tog=(label,on)=>{let l=el('label',ctr,'','tog'),c=el('input',l);c.type='checkbox';c.checked=on;el('span',l,label);return c}
 let pairs=new Set();for(let g of data.groups)for(let a of g.nums)for(let b of g.nums)if(a<b)pairs.add(a+'-'+b)
 let cMine=tog('My links ('+pairs.size+')',st.mine!==false),cAI=ai?tog('AI relations ('+(ai.relations?.length||0)+')',st.ai!==false):null,typeSel=null
 if(ai){
  typeSel=el('select',ctr);typeSel.setAttribute('aria-label','Relation type')
  el('option',typeSel,'All relation types').value='all'
  for(let [k,[name]] of Object.entries(REL))if(ai.relations?.some(x=>x.type===k))el('option',typeSel,name).value=k
  typeSel.value=st.type&&[...typeSel.options].some(o=>o.value===st.type)?st.type:'all'
 }
 let sel=el('select',ctr);sel.setAttribute('aria-label','Focus reference')
 for(let n of [0,...data.numbers])el('option',sel,n?'Focus ['+n+']':'All references').value=n
 sel.value=data.numbers.includes(+st.focus)?st.focus:0
 let canvas=sv('svg',box,{viewBox:'0 0 680 440',width:'100%',role:'img','aria-label':'Reference map'})
 canvas.style.cssText='display:block;max-height:54vh;background:#101f31;border-radius:12px;margin-top:6px'
 let legend=el('div',box,'','legend'),detail=el('div',box)
 function paint(){
  canvas.replaceChildren();detail.replaceChildren();legend.replaceChildren()
  let focus=+sel.value,mine=cMine.checked,showAI=!!cAI?.checked,type=typeSel?.value||'all'
  Object.assign(st,{mine,ai:showAI,type,focus})
  let groups=mine?data.groups.filter(g=>!focus||g.nums.includes(focus)):[],me=new Map()
  for(let g of groups)for(let a of g.nums)for(let b of g.nums)if(a<b&&(!focus||a===focus||b===focus)){
   let k=a+'-'+b,o=me.get(k)||{a,b,count:0,color:g.color};o.count++;me.set(k,o)
  }
  let rels=showAI?(ai.relations||[]).filter(x=>REL[x.type]&&(type==='all'||x.type===type)&&(!focus||x.from===focus||x.to===focus)):[]
  let clusterOf=new Map()
  if(showAI)(ai.clusters||[]).forEach((c,i)=>c.refs.forEach(n=>{if(!clusterOf.has(n))clusterOf.set(n,i)}))
  let ids=focus?[focus,...new Set([...[...me.values()].flatMap(e=>[e.a,e.b]),...rels.flatMap(x=>[x.from,x.to])].filter(n=>n!==focus))]:data.numbers.slice()
  if(!focus&&clusterOf.size)ids.sort((a,b)=>(clusterOf.get(a)??99)-(clusterOf.get(b)??99)||a-b)
  let show=ids.slice(0,120),pos=new Map(),C=[340,220],R=[300,190],others=focus?show.slice(1):show
  others.forEach((n,i)=>{let t=2*Math.PI*i/others.length-Math.PI/2;pos.set(n,[C[0]+R[0]*Math.cos(t),C[1]+R[1]*Math.sin(t)])})
  if(focus)pos.set(focus,C)
  let rad=show.length>80?7:show.length>45?10:14
  let bend=(p1,p2,k)=>focus?null:[C[0]+((p1[0]+p2[0])/2-C[0])*k,C[1]+((p1[1]+p2[1])/2-C[1])*k]
  let dpath=(p1,p2,c)=>c?'M'+p1+' Q'+c+' '+p2:'M'+p1+' L'+p2
  for(let e of me.values()){
   if(!pos.has(e.a)||!pos.has(e.b))continue
   let p1=pos.get(e.a),p2=pos.get(e.b)
   let l=sv('path',canvas,{d:dpath(p1,p2,bend(p1,p2,.42)),fill:'none',stroke:hex(e.color,'#82d3dd'),'stroke-opacity':focus?.95:.6,'stroke-width':Math.min(6,1+e.count),'stroke-linecap':'round'})
   sv('title',l,{}).textContent='My link: ['+e.a+'] and ['+e.b+'], '+e.count+' passage(s)'
  }
  for(let x of rels){
   if(!pos.has(x.from)||!pos.has(x.to))continue
   let [name,color,dir,verb]=REL[x.type],p1=pos.get(x.from),p2=pos.get(x.to),c=bend(p1,p2,.15)
   let l=sv('path',canvas,{d:dpath(p1,p2,c),fill:'none',stroke:color,'stroke-opacity':.9,'stroke-width':1.7,'stroke-dasharray':'5 4'})
   sv('title',l,{}).textContent='AI: ['+x.from+'] '+verb+' ['+x.to+']. '+x.reason
   if(dir){
    let from=c||p1,dx=p2[0]-from[0],dy=p2[1]-from[1],len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len,tx=p2[0]-ux*(rad+2),ty=p2[1]-uy*(rad+2),s=7
    sv('polygon',canvas,{points:[tx,ty,tx-ux*s-uy*s*.55,ty-uy*s+ux*s*.55,tx-ux*s+uy*s*.55,ty-uy*s-ux*s*.55].map(v=>v.toFixed(1)).join(' '),fill:color})
   }
  }
  for(let [n,[x,y]] of pos){
   let g=sv('g',canvas,{cursor:'pointer'}),ci=clusterOf.get(n)
   sv('circle',g,{cx:x,cy:y,r:rad,fill:n===focus?'#f9bf68':ci!=null?CLUSTER[ci%CLUSTER.length]:'#caede6',stroke:'#0e2531','stroke-width':.8})
   sv('text',g,{x,y:y+(rad>9?4:2.5),'font-size':rad>9?(n>99?9:12):6.5,'text-anchor':'middle',fill:'#0e2531'}).textContent=n
   let tip=opts.label?.(n);if(tip)sv('title',g,{}).textContent='['+n+'] '+tip
   g.addEventListener('click',()=>{sel.value=n===focus?0:n;paint()})
  }
  let leg=(name,color,dash)=>{let s=el('span',legend),sw=el('span',s,'','sw');sw.style.borderTop='3px '+(dash?'dashed ':'solid ')+color;s.append(doc.createTextNode(name))}
  if(mine)leg('My links','#82d3dd',false)
  if(showAI)for(let [k,[name,color,dir]] of Object.entries(REL))if(rels.some(x=>x.type===k))leg('AI · '+name+(dir?' (→)':''),color,true)
  if(focus){
   el('p',detail,'['+focus+'] '+(opts.label?.(focus)||'')).style.fontWeight='600'
   let row=el('div',detail,'','row'),pages=opts.cites?.[focus]
   if(opts.focusRef)el('button',row,'Show in bibliography').addEventListener('click',()=>Promise.resolve(opts.focusRef(focus)).catch(()=>{}))
   if(pages?.length){row.append(doc.createTextNode('Cited on'));for(let pg of pages.slice(0,12))el('button',row,'p. '+pg).addEventListener('click',()=>opts.go?.(pg))}
  }
  if(groups.length){
   el('h3',detail,'My links')
   for(let g of groups){let row=el('p',detail),b=el('button',row,'p. '+g.page+' · '+g.label);b.addEventListener('click',()=>opts.go?.(g.page));row.append(doc.createTextNode('  '+plainMath(g.text||'')))}
  }
  if(showAI){
   if(focus&&rels.length){
    el('h3',detail,'AI relations')
    for(let x of rels){
     let other=x.from===focus?x.to:x.from,row=el('p',detail),b=el('button',row,'['+other+']')
     b.addEventListener('click',()=>{sel.value=other;paint()})
     row.append(doc.createTextNode('  '+(x.from===focus?'This':'['+x.from+']')+' '+REL[x.type][3]+' '+(x.to===focus?'this':'['+x.to+']')+'. '+x.reason))
    }
   }else if(!focus&&ai.clusters?.length){
    el('h3',detail,'AI themes')
    ai.clusters.forEach((c,i)=>{let row=el('p',detail),dot=el('span',row,'','dot');dot.style.background=CLUSTER[i%CLUSTER.length];row.append(doc.createTextNode(c.label+'  '+c.refs.map(n=>'['+n+']').join(' ')+(c.summary?'\n'+c.summary:'')))})
   }
   el('small',detail,'AI relations are suggestions from the reference list and the citing sentences ('+(ai.model||'Claude')+'). Check them against the papers before relying on them.')
  }
  if(ids.length>show.length)el('p',detail,'Showing '+show.length+' of '+ids.length+'. Pick a reference to focus.')
  if(!me.size&&!rels.length)el('p',detail,focus?'No links for this reference with the current layers.':'Nothing to draw yet. Turn on a layer, build your links, or generate AI relations.')
 }
 for(let c of [cMine,cAI,typeSel,sel])if(c)c.addEventListener('change',paint)
 paint()
}

// ---------- Claude ----------
const AI_SYSTEM='You analyse the reference list of one scientific paper and propose how the cited works relate to each other. Use only the text you are given. Never invent results, years or authors. Reply with a single JSON object and nothing else.'
function aiPrompt(p,nums,cites){
 let refs=nums.map(n=>{
  let r=p.refs[n]||{},bits=[cleanRaw(r.raw||p.anchors?.[n]?.raw||''),r.title&&'Title: '+r.title,r.year&&'Year: '+r.year,r.material&&'Material: '+r.material,r.technique&&'Technique: '+r.technique,r.conditions&&'Conditions: '+r.conditions].filter(Boolean)
  return '['+n+'] '+(bits.join(' | ')||'(no text detected)')
 }).join('\n')
 let lines=[],budget=42000,ok=new Set(nums)
 for(let c of cites?.list||[]){
  let ns=c.nums.filter(n=>ok.has(n));if(!ns.length)continue
  let line='p.'+c.page+' cites '+fmtNums(ns)+': '+c.text
  if((budget-=line.length)<0)break
  lines.push(line)
 }
 let limit=Math.min(150,Math.max(10,nums.length*2))
 return 'Paper: '+JSON.stringify(p.title||'')+'\nValid reference numbers: '+nums.join(', ')+'\n\nREFERENCE LIST\n'+refs+'\n\nCITING SENTENCES FROM THE PAPER\n'+(lines.join('\n')||'(none extracted)')+
 '\n\nTASK\n1. Group the references into 3 to 8 themes. Each reference belongs to at most one theme. Leave out references with too little information.\n2. List relations between pairs of references that the text above supports.\nRelation types:\n- builds_on: "from" extends, follows up or reproduces "to" (to is the earlier work)\n- theory_for: "from" gives the theory or model used to explain "to"\n- reviews: "from" is a review that covers "to"\n- same_method: both use the same technique or analysis\n- same_system: both study the same material, sample or system\n- supports: their results agree\n- contrasts: their results conflict, or they offer competing explanations\nRules: use only the valid numbers. At most '+limit+' relations. Each reason has at most 18 words and names the evidence (a shared citing sentence, the titles, the materials). Prefer fewer, well-supported relations.\n\nReply with JSON only:\n{"clusters":[{"label":"short theme","refs":[1,2],"summary":"one sentence"}],"relations":[{"from":1,"to":2,"type":"same_method","reason":"..."}]}'
}
function parseJSON(text){
 let s=String(text||'').replace(/```(?:json)?/g,'').trim(),i=s.indexOf('{'),j=s.lastIndexOf('}')
 if(i<0||j<i)throw Error('Claude did not return a map. Try again.')
 try{return JSON.parse(s.slice(i,j+1))}catch{throw Error('Claude returned malformed JSON. Try again.')}
}
function cleanAI(raw,nums,model){
 let ok=new Set(nums),used=new Set(),seen=new Set(),relations=[]
 let clusters=(Array.isArray(raw?.clusters)?raw.clusters:[]).slice(0,10).map(c=>({
  label:String(c?.label||'Theme').slice(0,60),summary:String(c?.summary||'').slice(0,240),
  refs:[...new Set((Array.isArray(c?.refs)?c.refs:[]).map(Number))].filter(n=>ok.has(n)&&!used.has(n)&&used.add(n)).sort((a,b)=>a-b)})).filter(c=>c.refs.length)
 for(let x of Array.isArray(raw?.relations)?raw.relations:[]){
  let a=+x?.from,b=+x?.to,t=String(x?.type||'')
  if(!ok.has(a)||!ok.has(b)||a===b||!REL[t])continue
  let k=REL[t][2]?a+'>'+b+t:Math.min(a,b)+'-'+Math.max(a,b)+t
  if(seen.has(k))continue
  seen.add(k);relations.push({from:a,to:b,type:t,reason:String(x.reason||'').slice(0,200)})
  if(relations.length>=200)break
 }
 return {model:String(model||''),created:new Date().toISOString(),clusters,relations}
}
async function askClaude(key,model,system,prompt){
 let ctl=typeof AbortController!=='undefined'?new AbortController():null,timer=ctl&&setTimeout(()=>ctl.abort(),240000)
 let res
 try{
  res=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:ctl?.signal,credentials:'omit',cache:'no-store',
   headers:{'x-api-key':key,'anthropic-version':'2023-06-01','content-type':'application/json','anthropic-dangerous-direct-browser-access':'true'},
   body:JSON.stringify({model,max_tokens:16000,system,messages:[{role:'user',content:prompt}]})})
 }catch(e){throw Error(e?.name==='AbortError'?'Claude took too long to answer. Try again.':'Could not reach api.anthropic.com. Check your connection.')}
 finally{if(timer)clearTimeout(timer)}
 let body=await res.json().catch(()=>null)
 if(!res.ok){
  let m=body?.error?.message||''
  throw Error(({401:'Claude rejected the API key. Choose Forget API key and enter it again.',403:'This API key cannot use the Messages API.',404:'Model "'+model+'" was not found. Change the model name next to the button.',429:'Rate limited by the Claude API. Wait a minute and try again.',529:'The Claude API is overloaded. Try again shortly.'})[res.status]||('Claude API '+res.status+(m?': '+m:'')))
 }
 if(body?.stop_reason==='max_tokens')throw Error('The answer was cut off. Try again, or generate for fewer references.')
 return parseJSON((body?.content||[]).filter(b=>b.type==='text').map(b=>b.text).join(''))
}

// ---------- public page ----------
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
function publicMap(layers){
 let mine=layers?.mine?.groups?.length?layers.mine:null,ai=layers?.ai?.relations?.length?layers.ai:null
 if(!mine&&!ai)return ''
 let groups=mine?.groups||[],rels=(ai?.relations||[]).filter(x=>REL[x.type]),both=!!(mine&&ai)
 let ids=[...new Set([...groups.flatMap(g=>g.nums),...rels.flatMap(x=>[x.from,x.to])].map(Number))].filter(n=>n>0).sort((a,b)=>a-b)
 let html='<section class="sho-map"><style>.sho-map svg{width:100%;background:#152d3a;border-radius:12px}.sho-map label{margin-right:1.2em}'+(both?'.sho-map:has(#sho-mine:not(:checked)) .sho-mine,.sho-map:has(#sho-ai:not(:checked)) .sho-ai{display:none}':'')+'</style><h2>Reference map</h2>'
 if(both)html+='<p><label><input type="checkbox" id="sho-mine" checked> My links</label><label><input type="checkbox" id="sho-ai" checked> AI-suggested relations</label></p>'
 if(ids.length&&ids.length<=60){
  let pos=new Map(ids.map((n,i)=>{let t=2*Math.PI*i/ids.length-Math.PI/2;return [n,[Math.round(320+278*Math.cos(t)),Math.round(212+178*Math.sin(t))]]}))
  html+='<svg viewBox="0 0 640 424" role="img" aria-label="Reference map">'
  if(mine){
   let edges=new Map()
   for(let g of groups)for(let a of g.nums)for(let b of g.nums)if(a<b){let k=a+','+b;edges.set(k,1+(edges.get(k)||0))}
   html+='<g class="sho-mine">'
   for(let [pair,count] of edges){let [[x,y],[u,v]]=pair.split(',').map(n=>pos.get(+n));html+='<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="#69c2b7" stroke-opacity=".6" stroke-width="'+Math.min(6,count+1)+'"/>'}
   html+='</g>'
  }
  if(ai){
   html+='<g class="sho-ai">'
   for(let x of rels){let [[a,b],[c,d]]=[pos.get(x.from),pos.get(x.to)];html+='<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" stroke="'+REL[x.type][1]+'" stroke-width="1.6" stroke-dasharray="5 4"><title>'+escapeHTML('['+x.from+'] '+REL[x.type][3]+' ['+x.to+']')+'</title></line>'}
   html+='</g>'
  }
  for(let [n,[x,y]] of pos)html+='<circle cx="'+x+'" cy="'+y+'" r="'+(ids.length>36?11:16)+'" fill="#cfede7"/><text x="'+x+'" y="'+(y+4)+'" text-anchor="middle" font-size="'+(ids.length>36?9:12)+'" fill="#132f3b">'+Number(n)+'</text>'
  html+='</svg>'
 }
 if(mine)html+='<div class="sho-mine"><h3>My links</h3><p>References I marked together while reading, with the page of the passage.</p><ul>'+groups.map(g=>'<li>p. '+Number(g.page)+' · '+g.nums.map(n=>'['+Number(n)+']').join(' ')+'</li>').join('')+'</ul></div>'
 if(ai)html+='<div class="sho-ai"><h3>AI-suggested relations</h3><p>Suggested by '+escapeHTML(ai.model||'Claude')+' from the reference list and citing sentences. Not checked against the cited papers.</p><ul>'+rels.map(x=>'<li>['+Number(x.from)+'] '+escapeHTML(REL[x.type][3])+' ['+Number(x.to)+']. '+escapeHTML(x.reason)+'</li>').join('')+'</ul></div>'
 return html+'</section>'
}
function makePublic(p,text,layers){
 let title=p.title.replace(/[<>{}\r\n]/g,' ').trim()
 return '---\nlayout: review\nsho_id: '+p.id+'\ntitle: '+JSON.stringify(title)+'\ndate: '+localDay()+'\n---\n<div style="white-space:pre-wrap;overflow-wrap:anywhere">'+escapeHTML(text)+'</div>\n'+publicMap(layers)
}
async function publish(t,p,text,layers){
 let old=await site(t,p.id)
 let bytes=new TextEncoder().encode(makePublic(p,text,layers))
 if(bytes.length>900000)throw Error('Shorten the review before publishing.')
 await site(t,p.id,'PUT',{sha:old?.sha,content:btoa(Array.from(bytes,v=>String.fromCharCode(v)).join('')),message:'Publish SHO review'})
}

// ---------- plugin lifecycle ----------
let token='',claudeKey='',timer,installed=new Map(),sessions=new Map(),pluginID='paper-reader-sho@local.invalid'
const wait=n=>Zotero.Promise.delay(n)
function pref(k,d){try{let v=Zotero.Prefs.get('extensions.sho.'+k,true);return v===undefined||v===null?d:v}catch{return d}}
function setPref(k,v){try{Zotero.Prefs.set('extensions.sho.'+k,v,true)}catch{}}
function install(){}
function uninstall(){}
function html(doc,tag,text,cls){
 let e=doc.createElementNS(XHTML,tag)
 if(text)e.textContent=text
 if(cls)e.className=cls
 return e
}
function report(e){Zotero.debug("SHOtest failure "+e+" "+e?.stack);Zotero.logError(e);Services.prompt.alert(null,'SHO Reader',String(e?.message||e))}
function onPopup(ev){
 let s=sessions.get(ev?.reader)
 if(s?.selection)try{s.selection(ev)}catch(e){Zotero.debug('SHO selection '+e)}
}
function startup(data){
 if(data?.id)pluginID=data.id
 try{Zotero.Reader.registerEventListener('renderTextSelectionPopup',onPopup,pluginID)}catch(e){Zotero.debug('SHO popup hook '+e)}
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
 clearInterval(timer);for(let s of [...sessions.values()])s.close()
 try{Zotero.Reader.unregisterEventListener('renderTextSelectionPopup',onPopup)}catch{}
 for(let b of installed.values())b.remove();installed.clear();token='';claudeKey=''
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
   if(/^(references|bibliography|literature cited|works cited)\s*:?$/i.test(s)){head=true;found=0;cache.length=0}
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
const TEXT_STYLE={size:15,spacing:0,lh:1.25,width:30,bold:false,font:'sans',ink:'#154f61',color:'#d24b32',bg:true,math:true}
const ARROW_STYLE={head:'end',color:'#e0452b',width:2.5,size:12,bend:0,dash:false,math:true}
function stored(k,base){try{return {...base,...JSON.parse(pref(k,'{}'))}}catch{return {...base}}}
const clamp01=v=>Math.min(1,Math.max(0,v))
const overlap=(a,b)=>Math.min(a[2],b[2])-Math.max(a[0],b[0])>-1.5&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>-1.5
function letters(k){return (k>=26?letters(Math.floor(k/26)-1):'')+String.fromCharCode(65+k%26)}

async function openSHO(reader){
 let r=reader._internalReader,doc=reader._iframeWindow.document,w=Zotero.getMainWindow()
 let pdf=app(r._primaryView)?.pdfDocument
 if(!pdf)throw Error('Wait for the PDF to load and try again.')
 let file=Zotero.Items.get(reader.itemID),item=file.parentItem||file,doi=(item.getField('DOI')||'').trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi.org\//,'')
 let id=await hash(doi||item.libraryID+'/'+item.key)
 if([...sessions.values()].some(s=>s.id===id))throw Error('This paper is already open in SHO.')
 let path=PathUtils.join(PathUtils.profileDir,'sho-'+id+'.json')
 let p=await IOUtils.exists(path)?await IOUtils.readJSON(path):{id,days:{},refs:{},marks:[],dirty:[],page:1}
 p.days??={};p.refs??={};p.marks??=[];p.dirty??=[];p.anchors??={}
 p.title=item.getField('title')||'Untitled paper';p.authors=item.getField('firstCreator')||'';p.doi=doi;p.total=pdf.numPages
 let old=r.splitType,oldSize=r._state.splitSize,dead=false,interval,delay,queue=Promise.resolve(),armed=null,bound=new Map(),busy=false
 let draft=null,flash=null,focusList=[],zoomBefore=null,lastRight=false,lastSel='',linkCache=new Map(),destCache=new Map(),cites=null,mapState={mine:true,ai:true,type:'all',focus:0}
 let host=html(doc,'div');host.id='sho-desk';host.style.cssText='position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:2147483600;max-width:98vw;width:max-content'
 doc.body.append(host)
 let root=host.attachShadow({mode:'open'})
 root.append(html(doc,'style',`
 :host{color-scheme:light}*{box-sizing:border-box}section{font:14px/1.45 system-ui;color:#142f37;background:#fcfcf9;border-radius:12px;box-shadow:0 6px 30px #00182040;border:1px solid #b8caca;padding:13px;width:min(700px,95vw);max-height:70vh;overflow:auto;margin:0 auto 7px;user-select:text}
 nav{display:flex;align-items:center;gap:4px;padding:7px;background:#142f37;border-radius:10px;box-shadow:0 3px 18px #0003;flex-wrap:wrap;max-width:96vw;color:white;font:13px system-ui}nav span{padding:0 7px;max-width:245px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 button,input,textarea,select{font:inherit;color:#193940;background:white;border:1px solid #b8caca;border-radius:6px;padding:7px 10px;min-width:0}button{cursor:pointer;font-weight:550}button:hover{background:#d2efe9}nav button{border:0;background:#254650;color:white}nav button:hover,.primary{background:#087367;color:white}.primary:hover{background:#13544e}.danger{color:#ac2929}
 nav button.on{background:#0d7f72}nav input.quick{display:inline-block;width:210px;margin:0 2px;padding:5px 8px;background:#0e2a31;color:white;border:1px solid #3d646d}nav input.quick::placeholder{color:#9bb7bb}
 button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid #f0a020;outline-offset:1px}
 h2{margin:0;font-size:19px}h3{margin:12px 0 2px;font-size:15px}p{margin:7px 0;white-space:pre-wrap;overflow-wrap:anywhere}
 .row{display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin:7px 0}.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
 label{display:block;color:#315760;font-size:13px;margin:4px 0}input[type=checkbox]{display:inline;width:auto;margin-left:10px}input,textarea{display:block;width:100%;font-size:14px;margin-top:3px}input[type=color]{height:34px;padding:3px}input[type=range]{padding:0;border:0;accent-color:#087367}textarea{resize:vertical;min-height:74px}pre{font:14px/1.65 system-ui;white-space:pre-wrap;overflow-wrap:anywhere}small{display:block;color:#526b70;margin:4px 0}hr{border:none;border-top:1px solid #dae4e1}
 .sl{display:inline-block;width:128px;margin:2px 6px 2px 0}.sl b{float:right;font-weight:600;color:#193940}.ck{display:inline-flex;align-items:center;gap:5px;margin:4px 10px 4px 0}.ck input{margin:0}
 .syms{display:flex;flex-wrap:wrap;gap:3px;margin:6px 0}.sym{padding:2px 0;width:30px;font-weight:400}
 .preview{min-height:30px;padding:6px 10px;border:1px dashed #9db7b7;border-radius:6px;background:white;margin:6px 0;white-space:pre-wrap;overflow-wrap:anywhere}
 .strip{display:flex;gap:4px;align-items:center;flex-wrap:wrap;width:max-content;max-width:96vw;margin:0 auto 6px;padding:5px 8px;background:#fffaf0;border:1px solid #e3c77f;border-radius:10px;box-shadow:0 3px 14px #0002;font:13px system-ui;color:#5a4410}
 .strip b{margin-right:4px}.strip button{padding:3px 9px}.chip{border-radius:999px;background:#fff1c9;border-color:#e3c77f}
 .tog{display:inline-flex;align-items:center;gap:5px;margin:0 8px 0 0}.tog input{margin:0}
 .legend{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:#40606a;margin:6px 0}.sw{display:inline-block;width:20px;height:0;vertical-align:middle;margin-right:5px}
 .dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:7px;vertical-align:baseline}
 `))
 function add(parent,tag,text,cls){let e=html(doc,tag,text,cls);parent.append(e);return e}
 let pane=add(root,'section'),stripEl=add(root,'div','','strip'),bar=add(root,'nav');pane.hidden=true;stripEl.hidden=true
 function btn(parent,label,fn,cls){
  let e=add(parent,'button',label,cls);e.addEventListener('click',ev=>{ev.stopPropagation();Promise.resolve().then(fn).catch(report)});return e
 }
 let status=add(bar,'span','Finding references…')
 function msg(t){status.textContent=t;status.title=t}
 function field(where,label,value='',type='text',ph=''){
  let wrap=add(where,'label',label),e=add(wrap,type==='area'?'textarea':'input')
  if(type!=='area')e.type=type
  e.value=value??'';e.placeholder=ph;return e
 }
 function slider(where,label,value,min,max,step,unit){
  let wrap=add(where,'label','','sl'),out=html(doc,'b');wrap.append(doc.createTextNode(label),out)
  let e=add(wrap,'input');e.type='range';e.min=min;e.max=max;e.step=step;e.value=value
  let show=()=>{out.textContent=String(+(+e.value).toFixed(2))+unit};e.addEventListener('input',show);show();return e
 }
 function check(where,label,on){let wrap=add(where,'label','','ck'),e=add(wrap,'input');e.type='checkbox';e.checked=!!on;wrap.append(doc.createTextNode(label));return e}
 function hide(){pane.hidden=true;pane.replaceChildren();if(draft){draft=null;redraw()}}
 function screen(title,keep=false){
  armed=null;if(!keep&&draft){draft=null;redraw()}
  pane.replaceChildren();pane.hidden=false;pane.scrollTop=0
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
  for(let [d,fn] of bound)try{d.removeEventListener('pointerdown',fn.down,true);d.removeEventListener('keydown',fn.key,true);clearLayer(d);d.getElementById('sho-style')?.remove()}catch{}
  try{host.remove();if(!old)r.disableSplitView();else if(old==='horizontal')r.toggleHorizontalSplit(true);r.setSplitViewSize(oldSize)}catch{}
 }
 sessions.set(reader,{close,id,selection:onSelection})
 r.toggleVerticalSplit(true);r.setSplitViewSize('50%')
 function jump(n,right=true){
  if(!(n>=1&&n<=pdf.numPages))throw Error('Enter a valid PDF page number.')
  let viewer=app(right?r._secondaryView:r._primaryView)
  if(!viewer?.pdfDocument)throw Error('Reopen SHO to restore the split.')
  viewer.page=+n
 }

 // ----- geometry of the bibliography -----
 function colsOf(page){
  let xs=Object.values(p.anchors).filter(a=>a.page===page).map(a=>a.x).sort((a,b)=>a-b),cols=[]
  for(let x of xs)if(!cols.length||x-cols.at(-1).max>.2)cols.push({min:x,max:x});else cols.at(-1).max=x
  return cols
 }
 function colIndex(cols,x){
  if(!cols.length)return 0
  let best=0
  cols.forEach((c,k)=>{if(Math.abs(c.min-x)<Math.abs(cols[best].min-x))best=k})
  for(let k=0;k<cols.length;k++)if(x>=cols[k].min-.12&&(k===cols.length-1||x<cols[k+1].min-.12))return k
  return best
 }
 function extent(t){
  let cols=colsOf(t.page),k=colIndex(cols,t.x??0)
  let left=(cols[k]?.min??t.x??.06)-.012,right=cols[k+1]?cols[k+1].min-.016:.955
  let top=t.y-(t.click?.008:.0145)
  let next=Object.values(p.anchors).filter(a=>a.page===t.page&&colIndex(cols,a.x)===k&&a.y>t.y+.006).sort((a,b)=>a.y-b.y)[0]
  let bottom=next?next.y-.0145:t.y+.03
  if(bottom-top>.2)bottom=top+.06
  return {left,top,width:Math.max(.05,right-left),height:Math.max(.012,bottom-top)}
 }
 function markPoints(a){
  if(a.auto)return a.nums.map(n=>p.anchors[n]&&{...p.anchors[n],n,right:true}).filter(Boolean)
  return a.points||[]
 }
 function allMarks(){
  let list=p.marks.map((a,i)=>[a,i])
  if(draft){let i=draft._i;if(i!=null&&i>=0&&list[i])list[i]=[draft,i];else list.push([draft,-1])}
  return list
 }
 function tagOf(a,index){
  if(a.tag)return a.tag
  let k=0,end=index<0?p.marks.length:index
  for(let i=0;i<end;i++)if(kindOf(p.marks[i])==='link')k++
  return letters(k)
 }
 function nextColor(){return PALETTE[p.marks.filter(a=>kindOf(a)==='link').length%PALETTE.length]}
 function refText(n){let r=p.refs[n]||{};return r.title||cleanRaw(r.raw||p.anchors[n]?.raw||'')}

 // ----- drawing on the PDF pages -----
 function box(layer,g,css){
  let e=html(layer.ownerDocument,'div')
  e.style.cssText='position:absolute;'+['left','top','width','height'].filter(k=>g[k]!=null).map(k=>k+':'+(g[k]*100).toFixed(3)+'%;').join('')+css
  layer.append(e);return e
 }
 function draw(page,right){
  let num=+page.dataset.pageNumber,d=page.ownerDocument
  if(page.querySelector('.sho-ink'))return
  let layer=html(d,'div');layer.className='sho-ink'
  layer.style.cssText='position:absolute;inset:0;z-index:40;pointer-events:none;overflow:visible;container-type:size'
  page.append(layer)
  let w100=(page.clientWidth||816)/(app(right?r._secondaryView:r._primaryView)?.pdfViewer?.currentScale||1)
  let u=px=>'calc('+(px*100/w100).toFixed(4)+'cqw)'
  let marks=allMarks()
  // reference brackets, in lanes left of the numbers
  let lanes={}
  for(let [a,index] of marks){
   if(kindOf(a)!=='link')continue
   let pts=markPoints(a).filter(t=>!!t.right===right&&t.page===num);if(!pts.length)continue
   let cols=colsOf(num),by=new Map(),c=hex(a.color,'#d24b32'),ghost=a===draft?'opacity:.6;':'opacity:.92;'
   for(let t of pts){let k=cols.length?colIndex(cols,t.x):Math.round(t.x*4);by.has(k)?by.get(k).push(t):by.set(k,[t])}
   for(let [k,list] of by){
    list.sort((s,t)=>s.y-t.y)
    let lane=lanes[k]=(lanes[k]??-1)+1
    let edge=cols[k]?.min??Math.min(...list.map(t=>t.x))
    let x=Math.max(.004,edge-.009-lane*.0085),cy=t=>t.n!=null&&!t.click?t.y-.0045:t.y
    let low=cy(list[0]),high=cy(list.at(-1)),first=a.nums[0],last=a.nums.at(-1)
    box(layer,{left:x,top:low,height:Math.max(0,high-low)},'min-height:2px;border-left:'+u(2.2)+' solid '+c+';'+ghost)
    for(let t of list){
     if(a.range&&a.auto&&t.n!==first&&t.n!==last)continue
     box(layer,{left:x,top:cy(t),width:Math.max(.006,t.x-x-.003)},'border-top:'+u(2.2)+' solid '+c+';'+ghost)
    }
    if(a.range&&a.auto){
     if(!list.some(t=>t.n===first))box(layer,{left:x,top:Math.max(0,low-.014),height:.014},'border-left:'+u(2.2)+' dashed '+c+';'+ghost)
     if(!list.some(t=>t.n===last))box(layer,{left:x,top:high,height:.014},'border-left:'+u(2.2)+' dashed '+c+';'+ghost)
    }
    let tip=(a.label||fmtNums(a.nums,a.range))+(a.text?'  '+plainMath(a.text,a.math!==false):'')
    let badge=box(layer,{left:x,top:low},'transform:translate(-50%,-118%);font:700 '+u(8)+'/1.15 system-ui,sans-serif;color:white;background:'+c+';padding:'+u(1.2)+' '+u(4)+';border-radius:'+u(8)+';white-space:nowrap;pointer-events:auto;cursor:pointer;'+ghost)
    badge.textContent=tagOf(a,index);badge.title=tip
    if(a.text&&high-low>.03){
     let memo=box(layer,{left:x,top:low+.012},'max-height:'+((high-low-.012)*100).toFixed(3)+'%;transform:translateX(calc(-100% - '+u(2)+'));writing-mode:vertical-rl;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:500 '+u(7.5)+'/1.1 system-ui,sans-serif;color:'+c+';background:#ffffffcc;border-radius:'+u(2)+';pointer-events:auto;cursor:pointer;'+ghost)
     memo.textContent=plainMath(a.text,a.math!==false);memo.title=tip
     memo.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();if(a!==draft)linkEditor(index)})
    }
    badge.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();if(a!==draft)linkEditor(index)})
   }
  }
  // text notes
  for(let [a,index] of marks){
   if(kindOf(a)!=='text')continue
   let pt=a.points?.[0];if(!pt||!!pt.right!==right||pt.page!==num)continue
   let n=html(d,'div'),bg=a.bg!==false
   n.append(fmtMath(d,a.text||(a===draft?'Type your note…':''),a.math!==false))
   n.style.cssText='position:absolute;left:'+pt.x*100+'%;top:'+pt.y*100+'%;max-width:'+(a.width||30)+'%;font:'+(a.bold?650:400)+' '+u(a.size||15)+'/'+(a.lh||1.25)+' '+(a.font==='serif'?'Georgia,"Times New Roman",serif':'system-ui,sans-serif')+';letter-spacing:'+(+a.spacing||0)+'em;color:'+hex(a.ink,'#154f61')+';white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:auto;cursor:'+(a===draft?'move':'pointer')+';'+
    (bg?'background:#fffef3ec;border-left:'+u(3)+' solid '+hex(a.color,'#d24b32')+';padding:.25em .45em;border-radius:'+u(3)+';box-shadow:0 2px 7px #0002;':'text-shadow:0 0 2px #fff,0 0 2px #fff,0 0 3px #fff;')+
    (a===draft?'outline:1.5px dashed #087367;outline-offset:2px;':'')
   n.title=a===draft?'Drag to move':'Click to edit · drag to move'
   n.addEventListener('pointerdown',e=>grab(e,n,a,index,page))
   layer.append(n)
  }
  // arrows
  let arrows=marks.filter(([a])=>kindOf(a)==='arrow'&&a.page===num&&!!a.right===right&&a.x2!=null)
  if(arrows.length){
   let H=1000*(page.clientHeight&&page.clientWidth?page.clientHeight/page.clientWidth:1.294)
   let svg=d.createElementNS(SVGNS,'svg');svg.setAttribute('viewBox','0 0 1000 '+H.toFixed(1));svg.setAttribute('preserveAspectRatio','none')
   svg.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none';layer.append(svg)
   let sv=(tag,parent,att)=>{let e=d.createElementNS(SVGNS,tag);for(let k in att)e.setAttribute(k,att[k]);parent.append(e);return e},defs=sv('defs',svg,{})
   for(let [a,index] of arrows){
    let c=hex(a.color,'#e0452b'),sw=(+a.width||2.5)*1000/w100,id='sho-ah-'+num+'-'+(index<0?'d':index)
    let mk=sv('marker',defs,{id,viewBox:'0 0 10 10',refX:'8.5',refY:'5',markerWidth:'4.2',markerHeight:'4.2',orient:'auto-start-reverse',markerUnits:'strokeWidth'})
    sv('path',mk,{d:'M0,0 L10,5 L0,10 z',fill:c})
    let x1=a.x1*1000,y1=a.y1*H,x2=a.x2*1000,y2=a.y2*H,b=+a.bend||0,cx=(x1+x2)/2-(y2-y1)*b,cy=(y1+y2)/2+(x2-x1)*b
    let dd=b?'M'+x1+','+y1+' Q'+cx+','+cy+' '+x2+','+y2:'M'+x1+','+y1+' L'+x2+','+y2
    let line=sv('path',svg,{d:dd,fill:'none',stroke:c,'stroke-width':sw.toFixed(2),'stroke-linecap':'round'})
    if(a.dash)line.setAttribute('stroke-dasharray',(sw*3).toFixed(1)+' '+(sw*2.2).toFixed(1))
    if(a===draft)line.setAttribute('stroke-opacity','.7')
    if(a.head==='end'||a.head==='both')line.setAttribute('marker-end','url(#'+id+')')
    if(a.head==='start'||a.head==='both')line.setAttribute('marker-start','url(#'+id+')')
    let edit=e=>{if(e.button)return;e.stopPropagation();e.preventDefault();if(a!==draft&&index>=0)editArrow(index)}
    let hit=sv('path',svg,{d:dd,fill:'none',stroke:'transparent','stroke-width':Math.max(sw*4,14).toFixed(1)});hit.style.cssText='pointer-events:stroke;cursor:pointer'
    hit.addEventListener('pointerdown',edit)
    if(a.text){
     let lx=b?(.25*x1+.5*cx+.25*x2):(x1+x2)/2,ly=b?(.25*y1+.5*cy+.25*y2):(y1+y2)/2
     let t=box(layer,{left:lx/1000,top:ly/H},'transform:translate(-50%,-50%);font:600 '+u(a.size||12)+'/1.2 system-ui,sans-serif;color:'+c+';background:#ffffffe8;padding:.1em .4em;border:'+u(1)+' solid '+c+';border-radius:'+u(4)+';white-space:pre;pointer-events:auto;cursor:pointer')
     t.append(fmtMath(d,a.text,a.math!==false));t.addEventListener('pointerdown',edit)
    }
   }
  }
  // selection focus highlight
  if(right&&flash&&Date.now()<flash.until)for(let t of flash.list)if(t.page===num&&t.y!=null){
   box(layer,extent(t),'background:#ffd75a3a;outline:'+u(2)+' solid #f0a020;border-radius:'+u(3)+';animation:shoPulse 1.1s ease-out 2').className='sho-pulse'
  }
 }
 function grab(e,el,a,index,page){
  if(e.button!==0)return
  e.stopPropagation();e.preventDefault()
  let d=page.ownerDocument,rect=page.getBoundingClientRect(),sx=e.clientX,sy=e.clientY,pt=a.points[0],moved=false
  let move=ev=>{
   let dx=ev.clientX-sx,dy=ev.clientY-sy
   if(!moved&&Math.hypot(dx,dy)<4)return
   moved=true;ev.preventDefault()
   el.style.left=clamp01(pt.x+dx/rect.width)*100+'%';el.style.top=clamp01(pt.y+dy/rect.height)*100+'%'
  }
  let up=ev=>{
   d.removeEventListener('pointermove',move,true);d.removeEventListener('pointerup',up,true)
   if(!moved){if(a!==draft&&index>=0)editText(index);return}
   let np={...pt,x:clamp01(pt.x+(ev.clientX-sx)/rect.width),y:clamp01(pt.y+(ev.clientY-sy)/rect.height)}
   if(a===draft){draft.points=[np];redraw();return}
   p.marks[index].points=[np];save(true);redraw();msg('Note moved')
  }
  d.addEventListener('pointermove',move,true);d.addEventListener('pointerup',up,true)
 }
 function redraw(){for(let d of bound.keys())clearLayer(d);tick()}
 function tick(){
  if(dead)return
  progress()
  if(flash&&Date.now()>flash.until){flash=null;for(let d of bound.keys())clearLayer(d)}
  for(let [v,right] of [[r._primaryView,false],[r._secondaryView,true]]){
   let d=v?._iframeWindow?.document;if(!d?.querySelector('.page'))continue
   if(!bound.has(d)){
    let down=e=>{
     lastRight=right
     if(!armed||e.button!==0)return
     let page=e.target?.closest?.('.page');if(!page)return
     e.preventDefault();e.stopImmediatePropagation()
     let rect=page.getBoundingClientRect(),f=armed
     try{f({page:+page.dataset.pageNumber,right,x:clamp01((e.clientX-rect.left)/rect.width),y:clamp01((e.clientY-rect.top)/rect.height)},{page,doc:d,e})}catch(err){report(err)}
    }
    let key=e=>{if(e.key==='Escape'&&armed){armed=null;if(draft&&pane.hidden){draft=null;redraw()}msg('Cancelled')}}
    bound.set(d,{down,key});d.addEventListener('pointerdown',down,true);d.addEventListener('keydown',key,true)
    if(!d.getElementById('sho-style')){
     let s=d.createElementNS(XHTML,'style');s.id='sho-style'
     s.textContent='@keyframes shoPulse{0%{box-shadow:0 0 0 0 #f0a020b0}100%{box-shadow:0 0 0 1.1em #f0a02000}}@media (prefers-reduced-motion:reduce){.sho-pulse{animation:none!important}}'
     ;(d.head||d.documentElement).append(s)
    }
   }
   let cur=app(v)?.page||1
   for(let page of d.querySelectorAll('.page[data-page-number]'))if(Math.abs(+page.dataset.pageNumber-cur)<3)draw(page,right)
  }
 }
 function storeMark(a,index){
  delete a._i
  if(kindOf(a)==='link'){for(let n of a.nums)p.refs[n]??={};delete p.map}
  if(index==null||index<0)p.marks.push(a);else p.marks[index]=a
  draft=null;armed=null;save(true);hide();redraw();msg('Saved · p. '+a.page)
 }

 // ----- selection on the left: show the cited entries on the right -----
 async function pageLinks(n){
  if(linkCache.has(n))return linkCache.get(n)
  let obj=await pdf.getPage(n),page=obj.wrappedJSObject||obj,list=await page.getAnnotations(),out=[]
  list=list?.wrappedJSObject||list||[]
  for(let i=0;i<list.length;i++){let x=list[i];if(x?.subtype==='Link'&&x.dest&&x.rect)out.push({rect:Array.from(x.rect,Number),dest:x.dest})}
  linkCache.set(n,out);return out
 }
 async function resolveDest(dest){
  let key=typeof dest==='string'?dest:null
  if(key&&destCache.has(key))return destCache.get(key)
  let loc=null
  try{
   let d=typeof dest==='string'?await pdf.getDestination(dest):dest
   if(d&&d.length){
    let ref=d[0],idx=typeof ref==='number'?ref:await pdf.getPageIndex(ref),num=idx+1
    if(num>=1&&num<=pdf.numPages){
     let obj=await pdf.getPage(num),page=obj.wrappedJSObject||obj,vp=page.getViewport({scale:1}),kind=d[1]?.name,x=null,y=null
     if(kind==='XYZ'){x=d[2];y=d[3]}else if(kind==='FitH'||kind==='FitBH')y=d[2];else if(kind==='FitR'){x=d[2];y=d[5]}
     loc={page:num,x:null,y:null}
     if(x!=null||y!=null){
      let pt=vp.convertToViewportPoint(x??0,y??0)
      if(x!=null)loc.x=clamp01(pt[0]/vp.width)
      if(y!=null)loc.y=clamp01(pt[1]/vp.height)
     }
    }
   }
  }catch(e){Zotero.debug('SHO dest '+e)}
  if(key)destCache.set(key,loc)
  return loc
 }
 function refAt(loc){
  if(loc.y==null)return null
  let best=null,score=.035
  for(let [n,a] of Object.entries(p.anchors)){
   if(a.page!==loc.page||loc.x!=null&&Math.abs(a.x-loc.x)>.2)continue
   let s=Math.abs(a.y-(loc.y+.012))+(a.y<loc.y-.006?.02:0)
   if(s<score){score=s;best=+n}
  }
  return best
 }
 function bibPage(n){return Object.values(p.anchors).some(a=>a.page===n)||p.refPage&&n>=p.refPage}
 function rectsOf(list){return Array.from(list||[],rc=>Array.from(rc,Number))}
 async function locate(sel){
  let pos=sel.position,sets=[[pos.pageIndex+1,rectsOf(pos.rects)]],out=[],seen=new Set()
  if(pos.nextPageRects)sets.push([pos.pageIndex+2,rectsOf(pos.nextPageRects)])
  for(let [pg,rects] of sets){
   let links=[];try{links=await pageLinks(pg)}catch(e){Zotero.debug('SHO links '+e)}
   for(let L of links){
    if(!rects.some(rc=>overlap(rc,L.rect)))continue
    let loc=await resolveDest(L.dest);if(!loc)continue
    let n=refAt(loc);if(n==null&&!bibPage(loc.page))continue
    let k=n!=null?'n'+n:loc.page+':'+Math.round((loc.y??0)*300)
    if(seen.has(k))continue;seen.add(k)
    out.push(n!=null?{...p.anchors[n],n}:loc)
   }
  }
  for(let n of textCites(sel.text))if(!seen.has('n'+n)&&p.anchors[n]){seen.add('n'+n);out.push({...p.anchors[n],n})}
  return out.sort((s,t)=>(s.n??1e9)-(t.n??1e9))
 }
 function onSelection(ev){
  if(dead||lastRight)return
  let sel=ev?.params?.annotation;if(!sel?.position)return
  if(ev.append&&ev.doc){
   let b=ev.doc.createElementNS(XHTML,'button');b.textContent='SHO link';b.title='Link the references cited in this selection'
   b.style.cssText='margin:4px;padding:3px 8px;border:0;border-radius:5px;background:#12675e;color:white;cursor:pointer;font:600 12px system-ui'
   b.addEventListener('click',e=>{e.stopPropagation();locate(sel).then(list=>{let nums=[...new Set(list.map(t=>t.n).filter(n=>n!=null))].sort((x,y)=>x-y);linkEditor(undefined,nums.length?fmtNums(nums,nums.length>2&&nums.at(-1)-nums[0]+1===nums.length)+' ':'')}).catch(report)})
   try{ev.append(b)}catch{}
  }
  let key='';try{key=sel.position.pageIndex+':'+JSON.stringify(rectsOf(sel.position.rects))}catch{key=String(sel.text)}
  if(key===lastSel||!pref('autoFocus',true))return
  lastSel=key
  locate(sel).then(list=>{if(list.length&&!dead)return focusRefs(list)}).catch(e=>Zotero.debug('SHO focus '+e))
 }
 async function focusRefs(list){
  list=list.filter(t=>t?.page);if(!list.length)return
  let v=r._secondaryView,a=app(v),d=v?._iframeWindow?.document,viewer=a?.pdfViewer
  if(!viewer||!d)return
  let t=list[0],cont=viewer.container,pageEl=()=>d.querySelector('.page[data-page-number="'+t.page+'"]')
  focusList=list;flash={list,until:Date.now()+9000};strip()
  if(!pageEl()||!cont){jump(t.page);return}
  if(pref('focusZoom',true)&&t.y!=null){
   let cur=viewer.currentScale||1,w100=pageEl().clientWidth/cur,frac=colsOf(t.page).length>1?.5:.82
   let target=Math.min(4,Math.max(.5,(cont.clientWidth-28)/(w100*frac)))
   if(w100>0&&Math.abs(target-cur)>.03){if(zoomBefore==null)zoomBefore=String(viewer.currentScaleValue||cur);viewer.currentScale=target;await wait(90);strip()}
  }
  let pr=pageEl().getBoundingClientRect(),cr=cont.getBoundingClientRect()
  cont.scrollTop+=pr.top-cr.top+(t.y!=null?t.y*pr.height-cont.clientHeight*.3:-8)
  if(t.y!=null&&pr.width>cont.clientWidth+4)cont.scrollLeft+=pr.left-cr.left+(extent(t).left-.045)*pr.width
  redraw()
 }
 function resetZoom(){
  let viewer=app(r._secondaryView)?.pdfViewer
  if(viewer&&zoomBefore!=null)viewer.currentScaleValue=zoomBefore
  zoomBefore=null;strip()
 }
 function strip(){
  stripEl.replaceChildren();stripEl.hidden=!focusList.length&&zoomBefore==null
  if(stripEl.hidden)return
  if(focusList.length){
   add(stripEl,'b','Cited here')
   for(let t of focusList.slice(0,24)){let b=btn(stripEl,t.n!=null?'['+t.n+']':'p. '+t.page,()=>focusRefs([t]),'chip');b.title=t.n!=null?refText(t.n):'Linked destination'}
   let nums=focusList.map(t=>t.n).filter(n=>n!=null)
   if(nums.length)btn(stripEl,'Link these',()=>linkEditor(undefined,fmtNums(nums,nums.length>2&&nums.at(-1)-nums[0]+1===nums.length)+' '))
  }
  if(zoomBefore!=null)btn(stripEl,'Reset zoom',resetZoom)
  btn(stripEl,'Hide',()=>{focusList=[];flash=null;redraw();strip()}).title='Hide this bar'
 }

 // ----- link groups: "[1]-[5] memo" -----
 function linkEditor(index,preset){
  let orig=index!=null&&index>=0?p.marks[index]:null
  screen(orig?'Edit link':'Link references')
  let line=field(pane,'References, then your memo',orig?((orig.label||fmtNums(orig.nums,orig.range))+' '+(orig.text||'')).trim():preset||'','text','[1]-[5] same growth method    or    [1], [4], [8] compare T_c')
  let info=add(pane,'small','')
  let row1=add(pane,'div','','row'),color=field(row1,'Color',orig?.color||nextColor(),'color'),tag=field(row1,'Tag',orig?.tag||'','text',tagOf(orig||{},orig?index:-1))
  color.style.width='70px';tag.style.width='90px';tag.maxLength=8
  function build(){
   let g=parseGroup(line.value)
   return {...(orig||{}),kind:'link',nums:g.nums,range:g.range,label:fmtNums(g.nums,g.range),text:g.memo,color:hex(color.value,'#d24b32'),tag:tag.value.trim(),page:orig?.page||app(r._primaryView).page,auto:true,points:[]}
  }
  let need=a=>(a.range?[a.nums[0],a.nums.at(-1)]:a.nums).filter(n=>!p.anchors[n])
  function live(){
   try{
    let a=build(),miss=need(a)
    info.textContent=a.nums.length+' reference'+(a.nums.length>1?'s':'')+(a.range?', one bracket over the range':', an arm to each entry')+(miss.length?'. Not found on the PDF: '+miss.join(', ')+'. Use Place manually.':'.')
    draft={...a,_i:orig?index:-1}
   }catch(e){info.textContent=line.value.trim()?e.message:'Type the numbers first, then the memo.';draft=null}
   redraw()
  }
  function commit(){
   let a=build()
   if(orig&&!orig.auto&&orig.nums.join()===a.nums.join()){a.auto=false;a.points=orig.points}
   else{let miss=need(a);if(miss.length)throw Error('Not found on the PDF: '+miss.join(', ')+'. Use Place manually.')}
   draft=null;storeMark(a,index);let t=p.anchors[a.nums[0]];if(t&&a.auto)try{jump(t.page)}catch{}
  }
  for(let e of [line,color,tag])e.addEventListener('input',live)
  line.addEventListener('keydown',e=>{
   if(e.key==='Enter'){e.preventDefault();try{commit()}catch(err){info.textContent=err.message}}
   else if(e.key==='Escape'){e.preventDefault();hide()}
  })
  let row=add(pane,'div','','row')
  btn(row,'Save link',commit,'primary')
  btn(row,'Place manually',()=>{
   let a=build();a.auto=false;a.points=[]
   let targets=a.range?[a.nums[0],a.nums.at(-1)]:a.nums
   let hint=()=>msg('Click just left of ['+targets[a.points.length]+'] on the right page')
   pane.hidden=true;draft=null;redraw();hint()
   armed=pt=>{
    let n=targets[a.points.length],q={...pt,n,click:true}
    if(pt.right)p.anchors[n]={...q,raw:p.anchors[n]?.raw||''}
    a.points.push(q)
    if(a.points.length>=targets.length)storeMark(a,index);else hint()
   }
  })
  if(orig)btn(row,'Delete',()=>{if(w.confirm('Delete this link?')){draft=null;p.marks.splice(index,1);delete p.map;save(true);hide();redraw()}},'danger')
  btn(row,'Cancel',hide)
  add(pane,'small','A dash ([1]-[5]) draws one bracket over the range. Commas ([1], [4], [8]) draw an arm to each entry. Brackets sit in the margin left of the reference numbers; each group gets its own lane and color. Enter saves.')
  live();line.focus()
 }

 // ----- text notes with live preview -----
 function textTool(){
  hide();msg('Click where the note goes · Esc cancels')
  armed=pt=>{armed=null;draft={kind:'text',text:'',...stored('textStyle',TEXT_STYLE),nums:[],page:pt.page,points:[pt],_i:-1};textEditor(null)}
 }
 function editText(index){let a=p.marks[index];draft={...TEXT_STYLE,...a,kind:'text',points:[...a.points],_i:index};textEditor(index)}
 function textEditor(index){
  let a=draft;screen(index!=null?'Edit note':'New note',true)
  let input=field(pane,'Note',a.text||'','area','B_1g, T_c, Delta_0, k^2, cm^-1, alpha, hbar, ->, <=');input.style.minHeight='56px'
  let pre=add(pane,'div','','preview')
  let syms=add(pane,'div','','syms')
  for(let s of 'α β γ δ Δ ε θ λ μ ν π ρ σ τ φ χ ψ ω Γ Λ Σ Ω ℏ ∇ ∂ ∞ ± × · ≈ ∝ ≤ ≥ ≠ → ↔ ⇒ ↑ ↓ ° Å ⊥ ∥ ⟨ ⟩'.split(' '))btn(syms,s,()=>insert(s),'sym').title='Insert '+s
  let row=add(pane,'div','','row')
  let size=slider(row,'Size ',a.size,8,52,1,' px'),sp=slider(row,'Spacing ',a.spacing,-.05,.4,.01,' em'),lh=slider(row,'Line ',a.lh,1,2,.05,''),wd=slider(row,'Width ',a.width,10,80,1,' %')
  let row2=add(pane,'div','','row')
  let ink=field(row2,'Text',a.ink,'color'),acc=field(row2,'Accent',a.color,'color');ink.style.width=acc.style.width='64px'
  let bold=check(row2,'Bold',a.bold),serif=check(row2,'Serif',a.font==='serif'),bg=check(row2,'Box',a.bg!==false),math=check(row2,'Auto math',a.math!==false)
  function sync(){
   Object.assign(draft,{text:input.value,size:+size.value,spacing:+sp.value,lh:+lh.value,width:+wd.value,ink:ink.value,color:acc.value,bold:bold.checked,font:serif.checked?'serif':'sans',bg:bg.checked,math:math.checked})
   pre.replaceChildren(fmtMath(doc,input.value||'Preview',math.checked))
   pre.style.cssText='font-weight:'+(bold.checked?650:400)+';letter-spacing:'+sp.value+'em;line-height:'+lh.value+';color:'+ink.value+';font-family:'+(serif.checked?'Georgia,serif':'system-ui,sans-serif')+';font-size:'+Math.min(28,+size.value)+'px'
   redraw()
  }
  function insert(s){
   let i=input.selectionStart??input.value.length,j=input.selectionEnd??i
   input.value=input.value.slice(0,i)+s+input.value.slice(j);input.focus();input.selectionStart=input.selectionEnd=i+s.length;sync()
  }
  for(let e of [input,size,sp,lh,wd,ink,acc,bold,serif,bg,math]){e.addEventListener('input',sync);e.addEventListener('change',sync)}
  function commit(){
   if(!draft?.text.trim())throw Error('Type a note first.')
   let m={...draft,text:draft.text.trim()};delete m._i;m.page=m.points[0].page
   setPref('textStyle',JSON.stringify(Object.fromEntries(Object.keys(TEXT_STYLE).map(k=>[k,m[k]]))))
   draft=null;storeMark(m,index)
  }
  input.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();hide()}
   else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();try{commit()}catch(err){msg(err.message)}}
  })
  let act=add(pane,'div','','row')
  btn(act,'Save note',commit,'primary')
  btn(act,'Move',()=>{pane.hidden=true;msg('Click the new position');armed=pt=>{armed=null;draft.points=[pt];pane.hidden=false;redraw();input.focus()}})
  if(index!=null)btn(act,'Delete',()=>{if(w.confirm('Delete this note?')){draft=null;p.marks.splice(index,1);save(true);hide();redraw()}},'danger')
  btn(act,'Cancel',hide)
  add(pane,'small','Underscore and caret make subscripts and superscripts: B_1g, k_F, cm^-1, e^(iωt). Greek names and arrows convert as you type. Ctrl+Enter saves. Drag the note on the page to move it.')
  sync();input.focus()
 }

 // ----- arrows -----
 function arrowTool(keep){
  hide();msg('Drag from start to end, or click start then end')
  let st=keep||stored('arrowStyle',ARROW_STYLE)
  armed=(pt,ctx)=>{
   draft={kind:'arrow',...st,text:st.text||'',nums:[],page:pt.page,right:pt.right,x1:pt.x,y1:pt.y,x2:null,y2:null,points:[pt],_i:keep?._i??-1}
   let d=ctx.doc,rect=ctx.page.getBoundingClientRect(),moved=false,raf=0
   let move=e=>{
    let x=clamp01((e.clientX-rect.left)/rect.width),y=clamp01((e.clientY-rect.top)/rect.height)
    if(!moved&&Math.hypot(x-draft.x1,y-draft.y1)<.008)return
    moved=true;e.preventDefault();e.stopPropagation();draft.x2=x;draft.y2=y
    if(!raf)raf=d.defaultView.requestAnimationFrame(()=>{raf=0;redraw()})
   }
   let up=e=>{
    d.removeEventListener('pointermove',move,true);d.removeEventListener('pointerup',up,true);e.stopPropagation()
    if(moved){armed=null;arrowEditor(draft._i>=0?draft._i:null);return}
    msg('Click the end point')
    armed=q=>{
     armed=null
     if(q.page!==draft.page||q.right!==draft.right){draft=null;redraw();throw Error('Put both ends on the same page.')}
     draft.x2=q.x;draft.y2=q.y;arrowEditor(draft._i>=0?draft._i:null)
    }
   }
   d.addEventListener('pointermove',move,true);d.addEventListener('pointerup',up,true)
  }
 }
 function editArrow(index){draft={...ARROW_STYLE,...p.marks[index],_i:index};arrowEditor(index)}
 function arrowEditor(index){
  let a=draft;screen(index!=null?'Edit arrow':'Arrow',true)
  let label=field(pane,'Label in the middle (optional)',a.text||'','text','Γ -> M cut, same k_F, T_c shift')
  let row=add(pane,'div','','row'),wrap=add(row,'label','Ends'),head=add(wrap,'select')
  for(let [v,t] of [['end','→  One end'],['both','↔  Both ends'],['start','←  Start only'],['none','—  Line only']])add(head,'option',t).value=v
  head.value=a.head||'end'
  let color=field(row,'Color',a.color,'color');color.style.width='64px'
  let wd=slider(row,'Width ',a.width,1,8,.5,' px'),size=slider(row,'Label ',a.size,8,28,1,' px'),bend=slider(row,'Curve ',a.bend||0,-.6,.6,.05,'')
  let row2=add(pane,'div','','row'),dash=check(row2,'Dashed',a.dash),math=check(row2,'Auto math',a.math!==false)
  function sync(){Object.assign(draft,{text:label.value,head:head.value,color:color.value,width:+wd.value,size:+size.value,bend:+bend.value,dash:dash.checked,math:math.checked});redraw()}
  for(let e of [label,head,color,wd,size,bend,dash,math]){e.addEventListener('input',sync);e.addEventListener('change',sync)}
  function commit(){
   let m={...draft,text:draft.text.trim()};delete m._i
   setPref('arrowStyle',JSON.stringify(Object.fromEntries(Object.keys(ARROW_STYLE).map(k=>[k,m[k]]))))
   draft=null;storeMark(m,index)
  }
  label.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();try{commit()}catch(err){msg(err.message)}}else if(e.key==='Escape'){e.preventDefault();hide()}})
  let act=add(pane,'div','','row')
  btn(act,'Save arrow',commit,'primary')
  btn(act,'Swap ends',()=>{Object.assign(draft,{x1:draft.x2,y1:draft.y2,x2:draft.x1,y2:draft.y1});redraw()})
  btn(act,'Redraw',()=>{let keep={...draft};pane.hidden=true;arrowTool(keep)})
  if(index!=null)btn(act,'Delete',()=>{if(w.confirm('Delete this arrow?')){draft=null;p.marks.splice(index,1);save(true);hide();redraw()}},'danger')
  btn(act,'Cancel',hide)
  add(pane,'small','Click an arrow or its label on the page to edit it later.')
  sync();label.focus()
 }

 // ----- lists -----
 function editMark(i){let k=kindOf(p.marks[i]);if(k==='link')linkEditor(i);else if(k==='arrow')editArrow(i);else editText(i)}
 function goMark(a){
  let k=kindOf(a)
  if(k==='link'){jump(a.page,false);let t=markPoints(a)[0];if(t)focusRefs([t]).catch(report)}
  else if(k==='arrow')jump(a.page,!!a.right)
  else jump(a.points[0].page,!!a.points[0].right)
 }
 function marks(){
  screen('Passage notes')
  if(!p.marks.length)add(pane,'p','Use Text, Arrow or Link to place your first note.')
  p.marks.forEach((a,i)=>{
   let k=kindOf(a),row=add(pane,'div','','row')
   btn(row,'Edit',()=>editMark(i))
   btn(row,'p. '+a.page,()=>{goMark(a);hide()})
   let t=add(row,'span');t.style.cssText='flex:1;overflow-wrap:anywhere;color:'+hex(k==='text'?a.ink:a.color,'#154f61')
   t.append(doc.createTextNode(k==='link'?tagOf(a,i)+'  '+a.label+'  ':k==='arrow'?'Arrow  ':''),fmtMath(doc,a.text||'',a.math!==false))
  })
 }
 function references(){
  screen('Reference index')
  let line=add(pane,'div','','row'),pg=field(line,'Bibliography page',p.refPage||pdf.numPages,'number'),number=field(line,'Reference #',1,'number')
  pg.style.width=number.style.width='92px'
  btn(line,'Set right page',()=>{jump(+pg.value);p.refPage=+pg.value;save();hide()})
  btn(line,'Edit reference',()=>editRef(+number.value),'primary')
  btn(line,'Rescan PDF',async()=>{
   msg('Scanning references…')
   let info=await scan(pdf,()=>dead),manual=Object.fromEntries(Object.entries(p.anchors).filter(([,a])=>a.click))
   p.anchors={...info.data,...manual}
   for(let [n,a] of Object.entries(p.anchors))p.refs[n]??={raw:a.raw}
   if(info.start)p.refPage=info.start
   save(true);redraw();references();msg(Object.keys(p.anchors).length+' refs · p. '+p.refPage)
  })
  let zoom=check(pane,'When following a selection, zoom the right page into the cited entry',pref('focusZoom',true))
  zoom.addEventListener('change',()=>setPref('focusZoom',zoom.checked))
  add(pane,'p','Check detected entries against the PDF. Author roles and experimental details are yours to record.')
  for(let n of Object.keys(p.refs).sort((a,b)=>a-b)){
   let a=p.refs[n],row=add(pane,'div','','row')
   btn(row,'['+n+'] Edit',()=>editRef(+n))
   if(p.anchors[n])btn(row,'Show',()=>focusRefs([{...p.anchors[n],n:+n}]))
   let txt=add(row,'span',a.title||cleanRaw(a.raw)||'Add details');txt.style.flex=1
  }
 }
 function editRef(n){
  if(!Number.isInteger(n)||n<1||n>9999)throw Error('Choose a reference number between 1 and 9999.')
  let a=p.refs[n]||{};screen('Reference ['+n+']')
  if(a.raw)add(pane,'p',cleanRaw(a.raw))
  let grid=add(pane,'div','','grid'),inputs={}
  for(let [k,name] of Object.entries(fields))inputs[k]=field(grid,name,a[k],'text',({material:'Bi2212-OP78',technique:'Time-resolved ARPES',conditions:'10 K, 70 meV pump'})[k]||'')
  let row=add(pane,'div','','row')
  btn(row,'Save reference',()=>{for(let k in inputs)a[k]=inputs[k].value.trim();p.refs[n]=a;delete p.map;save(true);references()},'primary')
  btn(row,'Back',references)
  btn(row,'Delete entry',()=>{if(p.marks.some(a=>kindOf(a)==='link'&&a.nums.includes(n)))throw Error('Remove linked marks first.');if(w.confirm('Delete this reference entry?')){delete p.refs[n];delete p.map;save(true);references()}},'danger')
 }

 // ----- map -----
 function refNumbers(){return [...new Set([...Object.keys(p.refs),...Object.keys(p.anchors)].map(Number))].filter(n=>n>0).sort((a,b)=>a-b)}
 async function citeIndex(){
  let list=new Map(),pages={},last=Math.min(pdf.numPages,p.refPage||pdf.numPages)
  let put=(page,text,nums)=>{
   text=text.replace(/\s+/g,' ').trim();if(!text||!nums.length)return
   if(text.length>360)text=text.slice(0,360)+'…'
   let k=page+'|'+text,o=list.get(k)||{page,text,nums:[]};for(let n of nums){if(!o.nums.includes(n))o.nums.push(n);(pages[n]??=new Set()).add(page)};list.set(k,o)
  }
  for(let i=1;i<=last&&!dead;i++){
   let obj=await pdf.getPage(i),page=obj.wrappedJSObject||obj,vp=page.getViewport({scale:1}),c=await page.getTextContent(),items=(c.wrappedJSObject||c).items,words=[]
   let cut=i===last?Math.min(1.01,...Object.values(p.anchors).filter(a=>a.page===i).map(a=>a.y))-.02:1.01
   for(let j=0;j<items.length;j++){
    let it=items[j];if(!it?.str)continue
    let x=it.transform[4],y=it.transform[5],v=vp.convertToViewportPoint(x,y)
    if(v[1]/vp.height>cut)continue
    words.push({s:it.str,eol:!!it.hasEOL,x,y,w:it.width||0})
   }
   let text=words.map(t=>t.s+(t.eol?' ':'')).join('')
   for(let s of text.split(/(?<=[.!?])\s+(?=[A-Z(\[])/)){let nums=textCites(s);if(nums.length)put(i,s,nums)}
   let links=[];try{links=await pageLinks(i)}catch{}
   for(let L of links){
    let loc=await resolveDest(L.dest),n=loc&&refAt(loc);if(n==null)continue
    let mid=(L.rect[1]+L.rect[3])/2,cx=(L.rect[0]+L.rect[2])/2
    let near=words.filter(t=>Math.abs(t.y-mid)<14&&t.x+t.w>cx-260&&t.x<cx+260).sort((a,b)=>b.y-a.y||a.x-b.x)
    put(i,near.map(t=>t.s).join(' '),[n])
   }
  }
  return {list:[...list.values()],pages:Object.fromEntries(Object.entries(pages).map(([n,s])=>[n,[...s].sort((a,b)=>a-b)]))}
 }
 async function apiKey(){
  let k=claudeKey||pref('apiKey','');if(k)return k
  let obj={value:''}
  if(!Services.prompt.promptPassword(w,'Claude API key','Anthropic API key for AI relation maps. Requests go straight from Zotero to api.anthropic.com and are billed to your Anthropic account.',obj,null,{}))return ''
  k=obj.value.trim();obj.value=''
  if(!k)return ''
  if(!/^sk-ant-/.test(k)&&!w.confirm('This does not look like an Anthropic API key (sk-ant-…). Use it anyway?'))return ''
  claudeKey=k
  if(w.confirm('Remember this key on this computer?\n\nIt is stored unencrypted in Zotero preferences. Choose Cancel to keep it only until Zotero quits.'))setPref('apiKey',k)
  return k
 }
 async function generateAI(note){
  if(busy)throw Error('Another task is still running.')
  let nums=refNumbers();if(nums.length<2)throw Error('Detect or add at least two references first.')
  let key=await apiKey();if(!key)return
  busy=true
  try{
   note.textContent='Reading the citing sentences…'
   cites??=await citeIndex()
   note.textContent='Asking Claude about '+nums.length+' references. This usually takes under a minute.'
   let model=String(pref('model','claude-sonnet-5-6')).trim()||'claude-sonnet-5-6'
   let raw=await askClaude(key,model,AI_SYSTEM,aiPrompt(p,nums,cites))
   p.ai=cleanAI(raw,nums,model)
   if(!p.ai.relations.length&&!p.ai.clusters.length)throw Error('Claude found no supported relations for this paper.')
   mapState.ai=true;save(true);busy=false;mapScreen();msg('AI map · '+p.ai.relations.length+' relations')
  }catch(e){note.textContent=e.message}finally{busy=false}
 }
 function mapScreen(){
  screen('Reference map')
  let row=add(pane,'div','','row')
  btn(row,p.map?'Rebuild my links':'Build my links',()=>{p.map=graphData(p);save(true);mapScreen()},'primary')
  let note
  btn(row,p.ai?'Regenerate AI relations':'Generate AI relations',()=>generateAI(note))
  let model=add(row,'input');model.value=pref('model','claude-sonnet-5-6');model.title='Claude model used for AI relations';model.setAttribute('aria-label','Claude model')
  model.style.cssText='width:170px;display:inline-block;margin:0'
  model.addEventListener('change',()=>setPref('model',model.value.trim()||'claude-sonnet-5-6'))
  if(claudeKey||pref('apiKey',''))btn(row,'Forget API key',()=>{claudeKey='';setPref('apiKey','');mapScreen()})
  if(p.ai)btn(row,'Delete AI map',()=>{if(w.confirm('Delete the AI relations for this paper? Your own links stay.')){delete p.ai;save(true);mapScreen()}},'danger')
  note=add(pane,'small','')
  if(!p.map&&!p.ai){add(pane,'p','Build my links draws the groups you marked. Generate AI relations asks Claude to suggest themes and relations from the reference list and the citing sentences, shown as a separate layer.');return}
  let groups=p.map?.groups||[]
  let numbers=[...new Set([...refNumbers(),...groups.flatMap(g=>g.nums),...(p.ai?.clusters||[]).flatMap(c=>c.refs)])].sort((a,b)=>a-b)
  drawGraph(doc,add(pane,'div'),{numbers,groups,ai:p.ai},{state:mapState,label:refText,cites:cites?.pages,go:n=>jump(n,false),focusRef:n=>{let a=p.anchors[n];if(a)return focusRefs([{...a,n}])}})
 }

 // ----- review & sync -----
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
   if(final){data.review=p.review;data.map=p.map||null;data.ai=p.ai||null;data.memos=p.marks.map(a=>({kind:kindOf(a),page:a.page,label:a.label||'',text:a.text||''}))}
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
  let include=check(pane,'Include reference index',p.includeRefs!==false)
  let withMap=check(pane,'Include my map and source page numbers',!!p.map);withMap.disabled=!p.map
  let withAI=check(pane,'Include AI-suggested relations (labelled as AI)',false);withAI.disabled=!p.ai
  add(pane,'small','Only the title, the text below and the maps you tick are public. Daily entries and passage memos stay private. Build or generate maps under Map first.')
  let preview=field(pane,'Public review preview · edit before publishing','','area')
  preview.style.minHeight='145px'
  function refresh(){preview.value=summarize(p,include.checked)}
  let customized=p.publicDraft!==undefined
  if(customized)preview.value=p.publicDraft;else refresh()
  preview.oninput=()=>{customized=true;p.publicDraft=preview.value;save()}
  function rebuild(){customized=false;delete p.publicDraft;refresh();save()}
  include.onchange=()=>{if(customized&&!w.confirm('Replace edited preview with the current summary and selected references?')){include.checked=!include.checked;return}p.includeRefs=include.checked;rebuild()}
  summary.oninput=()=>{p.summary=summary.value;if(!customized)refresh();save()}
  btn(pane,'Rebuild preview from summary and references',()=>{if(!customized||w.confirm('Replace your edited preview?'))rebuild()})
  add(pane,'small','An edited preview is saved separately. Rebuild to include later changes to the summary or references.')
  let row=add(pane,'div','','row'),result=add(pane,'p')
  async function submit(final){
   if(busy)return
   let text=preview.value.trim(),layers={mine:withMap.checked?p.map:null,ai:withAI.checked?p.ai:null}
   if(final&&!summary.value.trim()&&!customized){result.textContent='Add a review summary first.';return}
   if(final&&!text){result.textContent='Check the public preview.';return}
   save(true)
   if(!token&&!await connect()){result.textContent='Saved locally. Nothing uploaded.';return}
   result.textContent='Syncing private log…'
   try{
    if(final){p.review=text;save(true)}
    result.textContent=await sync(final)
    if(final){
     busy=true;result.textContent='Private copy saved. Publishing review…'
     await publish(token,p,text,layers)
     result.textContent='Published. GitHub Pages may take a few minutes to rebuild.'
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

 // ----- toolbar -----
 btn(bar,'Text',textTool).title='Click a spot on either page, then type with a live preview'
 btn(bar,'Arrow',()=>arrowTool()).title='Drag on a page to draw an arrow, then add a label'
 btn(bar,'Link',()=>linkEditor()).title='Group references: [1]-[5] memo or [1], [4], [8] memo'
 let quick=add(bar,'input','','quick');quick.placeholder='[1]-[5] memo, then Enter';quick.setAttribute('aria-label','Quick link: reference numbers and memo')
 quick.addEventListener('keydown',e=>{
  if(e.key!=='Enter')return
  e.preventDefault()
  try{
   let g=parseGroup(quick.value),targets=g.range?[g.nums[0],g.nums.at(-1)]:g.nums
   if(targets.some(n=>!p.anchors[n])){linkEditor(undefined,quick.value);quick.value='';return}
   storeMark({kind:'link',nums:g.nums,range:g.range,label:fmtNums(g.nums,g.range),text:g.memo,color:nextColor(),tag:'',page:app(r._primaryView).page,auto:true,points:[]})
   quick.value='';try{jump(p.anchors[g.nums[0]].page)}catch{}
  }catch(err){msg(err.message)}
 })
 for(let [name,fn] of [['Notes',marks],['References',references],['Map',mapScreen],['Review',review]])btn(bar,name,fn)
 let follow=btn(bar,'',()=>{setPref('autoFocus',!pref('autoFocus',true));paintFollow()})
 function paintFollow(){let on=pref('autoFocus',true);follow.textContent=on?'Follow on':'Follow off';follow.className=on?'on':'';follow.title='When on, selecting a sentence on the left shows its cited references on the right, zoomed in'}
 paintFollow()
 btn(bar,'×',()=>{if(armed){armed=null;if(draft&&pane.hidden){draft=null;redraw()}msg('Placement cancelled')}else close()}).title='Cancel placement, or close SHO'
 interval=setInterval(tick,500)
 for(let i=0;i<90&&!app(r._secondaryView)?.pdfDocument;i++)await wait(100)
 if(dead)return
 let info=Object.keys(p.anchors).length?null:await scan(pdf,()=>dead).catch(e=>{Zotero.debug('SHOscan '+e+' '+e.stack);return {data:{},start:0}})
 if(dead)return
 if(info){
  p.anchors={...info.data,...p.anchors}
  for(let [n,a] of Object.entries(p.anchors))p.refs[n]??={raw:a.raw}
  p.refPage=p.refPage||info.start||pdf.numPages
 }
 await wait(300);if(dead)return
 jump(p.refPage||pdf.numPages);msg(Object.keys(p.anchors).length+' refs · p. '+p.refPage);tick();save()
}
