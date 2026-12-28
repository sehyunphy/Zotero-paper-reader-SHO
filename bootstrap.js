const XHTML='http://www.w3.org/1999/xhtml',SVGNS='http://www.w3.org/2000/svg',SCAN_V=2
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
// "[3]", "[1–5]" and, as in Science, "(1–4)" or "(22, 23)"; years like (2015) are skipped
function textCites(text){
 let out=new Set()
 for(let m of String(text||'').matchAll(/\[([^\[\]]{1,80})\]|\(([^()]{1,80})\)/g)){
  let body=m[1]??m[2]
  if(!/^[\d\s,;–—−~\-]+$/.test(body)||m[2]!=null&&/\d{4}/.test(body))continue
  try{for(let n of citations(body))out.add(n)}catch{}
  if(out.size>60)break
 }
 return [...out].sort((a,b)=>a-b)
}
function cleanRaw(s){return String(s||'').replace(/^\s*(?:\[\s*\d{1,4}\s*\]|\(\s*\d{1,4}\s*\)|\d{1,4}\s*[.)])\s*/,'').replace(/\s+/g,' ').trim()}

// ---------- reading a reference entry: authors, title, journal, year ----------
const PERSON=/^(?:\p{Lu}\p{Ll}?\.(?:\s?-?\p{Lu}\p{Ll}?\.)*\s?)+(?:(?:van|von|de|der|den|da|di|le|la|du|dos|del|ten)\s+)*\p{Lu}[\p{L}'’\-]+(?:\s\p{Lu}[\p{L}'’\-]+)?(?:\s+(?:Jr\.?|II|III))?(?:\s+et\s+al\.?)?$|^\p{Lu}[\p{L}'’\-]+(?:\s+\p{Lu}[\p{L}'’\-]+)?\s+et\s+al\.?$/u
function parseRef(raw){
 let s=cleanRaw(raw),o={raw:s,authors:'',list:[],first:'',short:'',title:'',journal:'',volume:'',pages:'',year:'',doi:''}
 let d=s.match(/\b(10\.\d{4,9}\/[^\s"<>]+)/);if(d)o.doi=d[1].replace(/[.,;)\]]+$/,'')
 let pre=s.replace(/\b(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)\S+/gi,'').trim()
 let t=pre.match(/(\d{1,5}[A-Z]?)\s*,\s*([A-Za-z]{0,2}\d+[A-Za-z]?(?:\s*[–\-]\s*[A-Za-z]{0,2}\d+[A-Za-z]?)?)\s*\((?:[^()]{0,40}?,\s*)?(\d{4})[a-z]?\)/)
 if(t){o.volume=t[1];o.pages=t[2].replace(/\s+/g,'');o.year=t[3];pre=pre.slice(0,t.index)}
 else{let y=pre.match(/\((?:[^()]{0,60}?,\s*)?((?:18|19|20)\d{2})[a-z]?\)/)||pre.match(/\b((?:19|20)\d{2})[a-z]?\b/);if(y){o.year=y[1];pre=pre.slice(0,y.index)}}
 pre=pre.replace(/[\s,;:]+$/,'')
 let q=pre.match(/[“"]([^”"]{8,})[”"]/),ti=-1,te=-1
 if(q){o.title=q[1].replace(/[\s,.]+$/,'');ti=q.index;te=q.index+q[0].length}
 else for(let m of pre.matchAll(/(?:\b\p{Lu}\.|et al\.)\s+(\p{Lu}[^]*?)\.\s+(?=\p{Lu})/gu)){
  let w=m[1].split(/\s+/);if(w.length>=4&&!/\bet al\b/.test(m[1])&&w.filter(x=>/^\p{Ll}{2,}/u.test(x)).length>=2){o.title=m[1];ti=m.index+m[0].indexOf(m[1]);te=m.index+m[0].length}
 }
 if(ti>=0){
  o.authors=pre.slice(0,ti).replace(/[\s,;:]+$/,'')
  o.journal=pre.slice(te).replace(/^[\s,.;:]+/,'').replace(/^in\s+/i,'')
 }else{
  let segs=pre.split(/,\s*/).map(x=>x.trim()).filter(Boolean),k=0
  while(k<segs.length&&PERSON.test(segs[k].replace(/^(?:and|&)\s+/,'')))k++
  o.authors=segs.slice(0,k).join(', ')
  let rest=segs.slice(k)
  if(t&&rest.length){o.journal=rest.pop();if(rest.length)o.title=rest.join(', ').replace(/^in\s+/i,'')}
  else if(rest.length){let x=rest.join(', ').replace(/^in\s+/i,'').replace(/\s*\([^)]*$/,'').replace(/[\s.]+$/,'').trim();if(x.length>6)o.title=x}
 }
 if(o.journal.length>90){o.title=o.title||o.journal;o.journal=''}
 let au=o.authors.replace(/\s+et\s+al\.?$/,'')
 o.list=/^\p{Lu}[\p{L}'’\-]+,\s*\p{Lu}\./u.test(au)
  ?(au.match(/\p{Lu}[\p{L}'’\-]+(?:\s+\p{Lu}[\p{L}'’\-]+)*,\s*(?:\p{Lu}\.\s?-?)+/gu)||[]).map(x=>{let [sur,ini]=x.split(/,\s*/);return ini.trim()+' '+sur})
  :au.split(/,\s*(?:and\s+|&\s*)?|\s+(?:and|&)\s+/).map(x=>x.trim()).filter(Boolean)
 o.first=o.list[0]||''
 o.short=!o.list.length?'':o.list.length>3||/et\s+al/.test(o.authors)?o.first+' et al.':o.list.join(', ')
 return o
}
function refInfo(p,n){
 let r=p.refs?.[n]||{},g=parseRef(r.raw||p.anchors?.[n]?.raw||''),c=r.cr||{}
 let list=c.authors?.length?c.authors:g.list
 let short=c.authors?.length?(list.length>3?list[0]+' et al.':list.join(', ')):g.short
 return {n,raw:g.raw,authors:short,first:list[0]||'',title:r.title||c.title||g.title,journal:r.journal||c.journal||g.journal,volume:g.volume||c.volume||'',pages:g.pages||c.page||'',year:r.year||c.year||g.year,doi:r.doi||g.doi||''}
}
function refURL(i){
 if(i.doi)return 'https://doi.org/'+i.doi
 let q=i.title?i.title+' '+(i.first||''):i.raw
 return 'https://scholar.google.com/scholar?q='+encodeURIComponent(q.trim())
}
function refLine(p,n){
 let i=refInfo(p,n),src=[i.journal,i.volume].filter(Boolean).join(' ')+(i.pages?', '+i.pages:'')
 let s=[i.authors,i.title,src].filter(Boolean).join(', ')
 if(s&&i.year)s+=' ('+i.year+')'
 return s||i.raw||'—'
}
async function crossref(raw){
 let res=await fetch('https://api.crossref.org/works?rows=1&select=DOI,title,container-title,short-container-title,author,issued,volume,page&query.bibliographic='+encodeURIComponent(raw.slice(0,300)),{credentials:'omit',cache:'no-store'})
 if(!res.ok)throw Error('Crossref returned '+res.status+'. Try again later.')
 return (await res.json())?.message?.items?.[0]||null
}
function crossrefMatch(it,g){
 if(!it?.DOI)return null
 let norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
 let year=it.issued?.['date-parts']?.[0]?.[0],fam=it.author?.[0]?.family
 if(!g.year&&!fam)return null
 if(g.year&&year&&String(year)!==g.year)return null
 if(fam&&!norm(g.raw).includes(norm(fam)))return null
 if(g.volume&&it.volume&&String(it.volume)!==g.volume)return null
 let ini=given=>String(given||'').split(/\s+/).filter(Boolean).map(w=>w.split('-').map(x=>x[0]?x[0]+'.':'').join('-')).join(' ')
 let strip=s=>String(s||'').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim()
 return {doi:it.DOI,cr:{title:strip(it.title?.[0]),journal:strip(it['short-container-title']?.[0]||it['container-title']?.[0]),year:year?String(year):'',volume:String(it.volume||''),page:String(it.page||''),authors:(it.author||[]).map(a=>[ini(a.given),a.family||a.name||''].filter(Boolean).join(' ')).filter(Boolean)}}
}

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
const refTag=nums=>nums.map(n=>'['+n+']').join(' ')
function memoTitle(a){let t=String(a.text||'').trim().split(/\n/)[0].trim();return t||('Linked on p. '+a.page)}
function summarize(p,include=false){
 let out=[],ai=p.ai||{}
 if(String(p.summary||'').trim())out.push(String(p.summary).trim(),'')
 if(ai.findings?.length){out.push('## Key findings');for(let k of ai.findings)out.push('- '+k);out.push('')}
 let groups=[]
 for(let c of ai.clusters||[])groups.push(c.label+' '+refTag(c.refs)+' '+(c.summary||'')+' (AI)')
 for(let a of (p.marks||[]).filter(a=>kindOf(a)==='link'&&a.nums?.length)){
  let rest=String(a.text||'').trim().split(/\n/).slice(1).join(' ').trim()
  groups.push(memoTitle(a)+' '+refTag(a.nums)+(rest?' '+rest:'')+' (mine, p. '+a.page+')')
 }
 if(groups.length){out.push('## Reference annotations (AI generated & by myself)');groups.forEach((g,i)=>out.push((i+1)+'. '+g.replace(/\s+/g,' ').trim()));out.push('')}
 if(ai.readNext?.length||ai.followUps?.length){
  out.push('## Read next')
  for(let r of ai.readNext||[]){let l=refLine(p,r.ref).replace(/\s+/g,' ');out.push('- ['+r.ref+'] '+(l.length>110?l.slice(0,109)+'\u2026':l)+(r.why?' \u2014 '+r.why:''))}
  for(let f of ai.followUps||[])out.push('- Newer: '+f.title+' ('+f.cite+')'+(f.doi?' https://doi.org/'+f.doi:''))
  out.push('')
 }
 if(include&&Object.keys(p.refs).length){
  out.push('## Reference index')
  for(let n of Object.keys(p.refs).sort((a,b)=>a-b)){let i=refInfo(p,n);out.push('['+n+'] '+refLine(p,n)+(i.doi?'  https://doi.org/'+i.doi:''))}
 }
 return out.join('\n').trim()
}
function kindOf(a){return a.kind||(a.nums?.length?'link':'text')}
function graphData(p){
 return {numbers:Object.keys(p.refs).map(Number),groups:p.marks.filter(a=>kindOf(a)==='link'&&a.nums.length).map(a=>({nums:a.nums,page:a.page,text:a.text,label:a.label}))}
}
const REL={
 same_claim:['Same point','#e86fb0',false,'is cited for the same point as'],
 builds_on:['Builds on','#e8912d',true,'builds on'],
 theory_for:['Theory for','#c9a400',true,'gives theory for'],
 reviews:['Reviews','#8a96a3',true,'reviews'],
 same_method:['Same method','#3d8bd9',false,'uses the same method as'],
 same_system:['Same system','#9b59d0',false,'studies the same system as'],
 supports:['Supports','#2e9e5b',false,'agrees with'],
 contrasts:['Contrasts','#d64545',false,'contrasts with']}
const CLUSTER=['#8fd3c7','#f7b7a3','#b9c6f2','#f3d98b','#cfb3e8','#a8d8a0','#f2a7c3','#d5d5d5']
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
   let k=a+'-'+b,o=me.get(k)||{a,b,count:0};o.count++;me.set(k,o)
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
   let l=sv('path',canvas,{d:dpath(p1,p2,bend(p1,p2,.42)),fill:'none',stroke:'#82d3dd','stroke-opacity':focus?.95:.6,'stroke-width':Math.min(6,1+e.count),'stroke-linecap':'round'})
   sv('title',l,{}).textContent='My link: ['+e.a+'] and ['+e.b+'], '+e.count+' passage(s)'
  }
  for(let x of rels){
   if(!pos.has(x.from)||!pos.has(x.to))continue
   let [name,color,dir,verb]=REL[x.type],p1=pos.get(x.from),p2=pos.get(x.to),c=bend(p1,p2,.15)
   let l=sv('path',canvas,{d:dpath(p1,p2,c),fill:'none',stroke:color,'stroke-opacity':x.verified===false?.35:.9,'stroke-width':1.7,'stroke-dasharray':'5 4'})
   sv('title',l,{}).textContent='AI: ['+x.from+'] '+verb+' ['+x.to+']. '+x.reason+(x.quote?'\n“'+x.quote+'”'+(x.page?' (p. '+x.page+')':''):'')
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
   let use=showAI&&ai.uses?.[focus];if(use){let u=el('p',detail,'In this paper: '+use.text,'use');if(use.page)el('button',u,'p. '+use.page,'mini').addEventListener('click',()=>opts.go?.(use.page))}
   let row=el('div',detail,'','row'),pages=opts.cites?.[focus]
   if(opts.focusRef)el('button',row,'Show in bibliography','ghost').addEventListener('click',()=>Promise.resolve(opts.focusRef(focus)).catch(()=>{}))
   if(pages?.length){row.append(doc.createTextNode('Cited on'));for(let pg of pages.slice(0,12))el('button',row,'p. '+pg,'ghost').addEventListener('click',()=>opts.go?.(pg))}
  }
  if(groups.length){
   el('h3',detail,'My links')
   for(let g of groups){let row=el('p',detail),b=el('button',row,'p. '+g.page+' · '+g.label,'ghost');b.addEventListener('click',()=>opts.go?.(g.page));row.append(doc.createTextNode('  '+plainMath(g.text||'')))}
  }
  if(showAI){
   if(focus&&rels.length){
    el('h3',detail,'AI relations')
    for(let x of rels){
     let other=x.from===focus?x.to:x.from,row=el('p',detail),b=el('button',row,'['+other+']','ghost')
     b.addEventListener('click',()=>{sel.value=other;paint()})
     row.append(doc.createTextNode('  '+(x.from===focus?'This':'['+x.from+']')+' '+REL[x.type][3]+' '+(x.to===focus?'this':'['+x.to+']')+'. '+x.reason))
     if(x.quote){
      let q=el('div',detail,'','quote');q.append(doc.createTextNode('“'+x.quote+'”'))
      if(x.page)el('button',q,'p. '+x.page,'mini').addEventListener('click',()=>opts.go?.(x.page))
      if(x.verified===false)el('span',q,'  Not found word for word in the text.','mut')
     }
    }
   }else if(!focus&&ai.clusters?.length){
    el('h3',detail,'AI themes')
    ai.clusters.forEach((c,i)=>{let row=el('p',detail),dot=el('span',row,'','dot');dot.style.background=CLUSTER[i%CLUSTER.length];row.append(doc.createTextNode(c.label+'  '+c.refs.map(n=>'['+n+']').join(' ')+(c.summary?'\n'+c.summary:'')))})
   }
   if(!focus)el('small',detail,'Select a reference to read the passages Claude used as evidence.')
   el('small',detail,(ai.source==='text'?'Claude read the main text of this paper':'Built from the reference list and citing sentences')+' ('+(ai.model||'Claude')+'). Relations are suggestions; faint lines mark quotes that could not be found word for word.')
  }
  if(ids.length>show.length)el('p',detail,'Showing '+show.length+' of '+ids.length+'. Pick a reference to focus.')
  if(!me.size&&!rels.length)el('p',detail,focus?'No links for this reference with the current layers.':'Nothing to draw yet. Turn on a layer, build your links, or generate AI relations.')
 }
 for(let c of [cMine,cAI,typeSel,sel])if(c)c.addEventListener('change',paint)
 paint()
}

// ---------- Claude ----------
const AI_SYSTEM='You are reading one scientific paper to map how the works it cites relate to each other, as the paper itself presents them. Base every statement on the paper\'s main text. Do not use outside knowledge about the cited works beyond what the reference list says. Reply with a single JSON object and nothing else.'
function aiPrompt(p,nums,body,cites){
 let refs=nums.map(n=>{
  let r=p.refs[n]||{},bits=[refLine(p,n),r.material&&'Material: '+r.material,r.technique&&'Technique: '+r.technique,r.conditions&&'Conditions: '+r.conditions].filter(Boolean)
  return '['+n+'] '+(bits.join(' | ')||'(no text detected)')
 }).join('\n')
 let text=String(body||'').slice(0,160000),lines=[],budget=42000,ok=new Set(nums)
 if(!text)for(let c of cites?.list||[]){
  let ns=c.nums.filter(n=>ok.has(n));if(!ns.length)continue
  let line='p.'+c.page+' cites '+fmtNums(ns)+': '+c.text
  if((budget-=line.length)<0)break
  lines.push(line)
 }
 let limit=Math.min(120,Math.max(10,nums.length*2))
 return 'PAPER: '+JSON.stringify(p.title||'')+'\nValid reference numbers: '+nums.join(', ')+'\n\nREFERENCE LIST (numbers are the paper\'s own)\n'+refs+
 (text?'\n\nMAIN TEXT OF THE PAPER (page markers look like [[page 2]]; citations appear as [n] or (n))\n'+text+(body.length>text.length?'\n[main text shortened]':''):'\n\nCITING SENTENCES FROM THE PAPER\n'+(lines.join('\n')||'(none extracted)'))+
 '\n\nTASK\nRead the main text and work out how the paper uses and connects its references.\n'+
 '1. "uses": for each reference the text cites, one phrase of at most 12 words saying what the paper cites it for, and the page of the first such mention.\n'+
 '2. "relations": pairs of references that the main text connects. Types:\n'+
 '- same_claim: cited together as support for the same specific statement\n'+
 '- supports: the paper presents one as confirming or agreeing with the other\n'+
 '- contrasts: the paper presents them as conflicting results or competing explanations\n'+
 '- builds_on: "from" extends or follows up "to"\n'+
 '- theory_for: "from" provides the theory or model the paper uses to explain the results of "to"\n'+
 '- same_method: the paper says they use the same technique\n'+
 '- same_system: the paper says they study the same material, sample or system\n'+
 '- reviews: "from" is a review the paper cites for the topic of "to"\n'+
 'For a group cited together for one statement you may give "refs":[a,b,c] instead of "from" and "to" (at most 6 numbers). For every relation give "quote": a verbatim excerpt of at most 30 words from the main text that shows the connection, "page": its page number, and "reason": at most 15 words in your own words.\n'+
 '3. "clusters": 3 to 8 themes that follow the paper\'s own argument, each with the references the paper discusses under it and a one-sentence summary.\n'+
 '4. "findings": 3 to 5 key findings or conclusions of this paper, each one sentence of at most 30 words, citing figure numbers such as (Fig. 2) when the main text supports it.\n'+
 '5. "read_next": the 3 cited references most worth reading next for a researcher working on '+focusText()+', each with "ref" and "why" (at most 20 words).\n'+
 'Rules: use only the valid reference numbers. Only relations the main text supports; do not infer relations from titles alone. At most '+limit+' relations.\n\n'+
 'Reply with JSON only:\n{"uses":[{"ref":1,"use":"...","page":1}],"relations":[{"from":1,"to":2,"type":"contrasts","quote":"...","page":2,"reason":"..."},{"refs":[3,4,5],"type":"same_claim","quote":"...","page":1,"reason":"..."}],"clusters":[{"label":"...","refs":[1,2],"summary":"..."}],"findings":["..."],"read_next":[{"ref":1,"why":"..."}]}'
}
function focusText(){try{let v=Zotero.Prefs.get('shoa.focus');if(v)return String(v).replace(/\s+/g,' ').slice(0,300)}catch{}return 'the topics of this paper'}
function normText(s){return String(s||'').toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/-\s*\n\s*/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()}
// true when most of the quote appears word for word in the paper
function quoteFound(q,body){
 let w=normText(q).split(' ').filter(Boolean);if(!w.length)return false
 if(w.length<=5)return (' '+body+' ').includes(' '+w.join(' ')+' ')
 let hit=0,all=0
 for(let i=0;i+5<=w.length;i++){all++;if(body.includes(w.slice(i,i+5).join(' ')))hit++}
 return hit/all>=.5
}
function parseJSON(text){
 let s=String(text||'').replace(/```(?:json)?/g,'').trim(),i=s.indexOf('{'),j=s.lastIndexOf('}')
 if(i<0||j<i)throw Error('Claude did not return a map. Try again.')
 try{return JSON.parse(s.slice(i,j+1))}catch{throw Error('Claude returned malformed JSON. Try again.')}
}
function cleanAI(raw,nums,model,body){
 let ok=new Set(nums),used=new Set(),seen=new Set(),relations=[],nb=body?normText(body):''
 let clusters=(Array.isArray(raw?.clusters)?raw.clusters:[]).slice(0,10).map(c=>({
  label:String(c?.label||'Theme').slice(0,60),summary:String(c?.summary||'').slice(0,240),
  refs:[...new Set((Array.isArray(c?.refs)?c.refs:[]).map(Number))].filter(n=>ok.has(n)&&!used.has(n)&&used.add(n)).sort((a,b)=>a-b)})).filter(c=>c.refs.length)
 for(let x of Array.isArray(raw?.relations)?raw.relations:[]){
  let t=String(x?.type||'');if(!REL[t])continue
  let quote=String(x.quote||'').replace(/\s+/g,' ').trim().slice(0,300),page=Number.isInteger(+x.page)&&+x.page>0?+x.page:null
  let verified=nb&&quote?quoteFound(quote,nb):null,reason=String(x.reason||'').slice(0,200)
  let pairs=[]
  if(Array.isArray(x.refs)){let g=[...new Set(x.refs.map(Number))].filter(n=>ok.has(n)).slice(0,6);for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++)pairs.push([g[i],g[j]])}
  else pairs.push([+x.from,+x.to])
  for(let [a,b] of pairs){
   if(!ok.has(a)||!ok.has(b)||a===b)continue
   let k=REL[t][2]?a+'>'+b+t:Math.min(a,b)+'-'+Math.max(a,b)+t
   if(seen.has(k))continue
   seen.add(k);relations.push({from:a,to:b,type:t,reason,quote,page,verified})
  }
  if(relations.length>=300)break
 }
 let uses={}
 for(let u of Array.isArray(raw?.uses)?raw.uses:[]){let n=+u?.ref;if(ok.has(n)&&u.use&&!uses[n])uses[n]={text:String(u.use).slice(0,140),page:Number.isInteger(+u.page)&&+u.page>0?+u.page:null}}
 let findings=(Array.isArray(raw?.findings)?raw.findings:[]).map(x=>String(x||'').replace(/\s+/g,' ').trim().slice(0,300)).filter(Boolean).slice(0,6)
 let readNext=[],rn=new Set()
 for(let x of Array.isArray(raw?.read_next)?raw.read_next:[]){let n=+x?.ref;if(ok.has(n)&&!rn.has(n)){rn.add(n);readNext.push({ref:n,why:String(x.why||'').replace(/\s+/g,' ').trim().slice(0,200)})}if(readNext.length>=5)break}
 return {model:String(model||''),created:new Date().toISOString(),source:nb?'text':'refs',clusters,relations,uses,findings,readNext}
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
 let groups=mine?.groups||[],rels=(ai?.relations||[]).filter(x=>REL[x.type]&&x.verified!==false),both=!!(mine&&ai)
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
 if(ai)html+='<div class="sho-ai"><h3>AI-suggested relations</h3><p>Suggested by '+escapeHTML(ai.model||'Claude')+' after reading the main text of this paper. Each relation rests on a passage of the paper; the cited papers themselves were not checked.</p><ul>'+rels.map(x=>'<li>['+Number(x.from)+'] '+escapeHTML(REL[x.type][3])+' ['+Number(x.to)+']. '+escapeHTML(x.reason)+(x.page?' (p. '+Number(x.page)+')':'')+'</li>').join('')+'</ul></div>'
 return html+'</section>'
}
const THEME_COLORS=['#69c2b7','#f2a65a','#8fb8f0','#e07a9a','#b9d36a','#c9a0f0','#f0d36a','#7fd6e8','#f08a6a','#a8b4c4']
function bracketNums(s){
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
   let item={n:groups.length+1,title:body.slice(0,first).trim()||('Group '+(groups.length+1)),nums:bracketNums(body),summary:body.slice(end).trim(),mine:/^mine/i.test(tag),tag:tag?(/^ai$/i.test(tag)?'AI':tag.replace(/^mine/i,'Mine')):''}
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
 let s='<svg class="sho-groupmap" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Reference link map: each cluster is one annotation group, numbers are references" style="width:100%;height:auto;display:block;border-radius:12px;background:#132f3b">'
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
const SHO_CSS='<style>.sho-figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr));gap:1.2rem;margin:1.2em 0 2em}.sho-figs figure{margin:0}.sho-figs img{width:100%;height:auto;border-radius:6px;border:1px solid var(--rule,#d8dce1);background:#fff}.sho-figs figcaption{font-size:.92em;margin-top:.45em;line-height:1.4}.sho-credit{display:block;font-family:var(--sans,system-ui);font-size:.78em;color:var(--muted,#5a6470);margin-top:.2em}.sho-groups{list-style:none;padding:0;margin:.6em 0 1.6em}.sho-groups li{display:grid;grid-template-columns:2rem 1fr;gap:0 .7rem;padding:.85em 0;border-top:1px solid var(--rule,#d8dce1);margin:0}.sho-n{width:1.7rem;height:1.7rem;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-family:var(--sans,system-ui);font-size:.8rem;font-weight:600;color:#132f3b;margin-top:.1em}.sho-n.mine{background:transparent;border:2.5px solid}.sho-tag{font-family:var(--sans,system-ui);font-size:.72rem;padding:.05em .55em;border-radius:1em;border:1px solid var(--rule,#d8dce1);color:var(--muted,#5a6470);margin-left:.5em;vertical-align:.15em;white-space:nowrap}.sho-refs{font-family:var(--sans,system-ui);font-size:.8rem;color:var(--muted,#5a6470);font-variant-numeric:tabular-nums;margin:.2em 0 .3em;line-height:1.6}.sho-ref{white-space:nowrap}.sho-note{font-family:var(--sans,system-ui);font-size:.85rem;color:var(--muted,#5a6470)}.sho-groupmap{margin:.4em 0 1.6em}</style>\n'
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
 return out+map()+(opts.ai?publicMap({ai:opts.ai}):'')+'</div>\n'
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
 let bytes=new TextEncoder().encode(makePublic(p,text,{map:opts.map,ai:opts.ai,figures:figs}))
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

// Finds the main paper's numbered reference list. Supplementary material after it,
// with its own heading or a list that restarts at 1, is ignored.
const REF_HEAD=/^(references(\s+and\s+notes)?|notes\s+and\s+references|references\s+cited|bibliography|literature\s+cited|works\s+cited)\s*:?$/i
const SUPP_HEAD=/^(supplementary|supplemental)\s+(materials?|information|text|methods|notes|data|figures?|tables?|references)\b|^supporting\s+information\b|^appendix\b/i
async function scan(pdf,stop){
 let events=[],texts=new Map()
 for(let i=1;i<=pdf.numPages&&!stop();i++){
  let obj=await pdf.getPage(i),page=obj.wrappedJSObject||obj,vp=page.getViewport({scale:1}),content=await page.getTextContent(),items=(content.wrappedJSObject||content).items
  let cands=[],other=[],heads=[]
  for(let j=0;j<items.length;j++){
   let a=items[j],s=a.str?.trim()||'';if(!s)continue
   let v=vp.convertToViewportPoint(a.transform[4],a.transform[5]),x=v[0]/vp.width,y=v[1]/vp.height
   if(REF_HEAD.test(s)){heads.push({type:'ref',x,y});continue}
   if(s.length<90&&SUPP_HEAD.test(s)){heads.push({type:'supp',x,y});continue}
   let m=s.match(/^\[\s*(\d{1,4})\s*\]/)||s.match(/^(\d{1,3})\.(?=\s|$)/)
   if(!m&&s==='['){let t=items.slice(j,j+4).map(t=>t.str).join('').match(/^\[\s*(\d{1,4})\s*\]/);if(t)m=t}
   let n=m?+m[1]:0
   if(n&&!s.startsWith('[')){
    let rest=s.slice(m[0].length).trim(),next=rest||(items[j+1]?.str||'').trim()||(items[j+2]?.str||'').trim()
    if(!/^[\p{L}“"(]/u.test(next))n=0
   }
   if(n)cands.push({n,page:i,x,y,raw:s.slice(0,340)});else other.push({s,x,y})
  }
  let xs=cands.map(c=>c.x).sort((a,b)=>a-b),cols=[]
  for(let x of xs)if(!cols.length||x-cols.at(-1)>.2)cols.push(x);else cols[cols.length-1]=Math.max(cols.at(-1),x)
  let col=x=>{let k=0;for(let i=0;i<cols.length;i++)if(x>=cols[i]-.12)k=i;return k}
  for(let c of cands)c.col=col(c.x)
  for(let h of heads)events.push({...h,page:i,col:col(h.x)})
  for(let c of cands)events.push({type:'cand',page:i,col:c.col,y:c.y,c})
  texts.set(i,{other,col})
 }
 events.sort((a,b)=>a.page-b.page||a.col-b.col||a.y-b.y)
 let runs=[],cur=null,headSeen=false,suppSeen=false
 for(let e of events){
  if(e.type==='ref'){headSeen=true;continue}
  if(e.type==='supp'){if(cur&&cur.list.length>=3)suppSeen=true;cur=null;continue}
  let c=e.c
  if(c.n===1){cur={list:[c],afterHead:headSeen,supp:suppSeen};runs.push(cur);continue}
  if(!cur)continue
  let last=cur.list.at(-1)
  if(c.page-last.page>1){cur=null;continue}
  if(c.n>last.n&&c.n-last.n<=3)cur.list.push(c)
 }
 let good=runs.filter(r=>r.list.length>=3),main=good.filter(r=>!r.supp)
 let pick=main.find(r=>r.afterHead)||main.sort((a,b)=>b.list.length-a.list.length)[0]||good[0]||runs.filter(r=>r.list.length>=2).sort((a,b)=>b.list.length-a.list.length)[0]
 if(!pick)return {data:{},start:0,supp:false}
 // attach each line of text to the entry above it in the same column
 let byPage=new Map()
 for(let c of pick.list)(byPage.get(c.page)||byPage.set(c.page,[]).get(c.page)).push(c)
 for(let [pg,list] of byPage){
  let {other,col}=texts.get(pg),lines=new Map(list.map(c=>[c,[]]))
  for(let t of other){
   let k=col(t.x),own=list.filter(c=>c.col===k&&c.y<=t.y+.004).sort((a,b)=>b.y-a.y)[0]
   if(!own||t.y-own.y>.14)continue
   let next=list.filter(c=>c.col===k&&c.y>own.y+.002).sort((a,b)=>a.y-b.y)[0]
   if(next&&t.y>next.y-.003)continue
   lines.get(own).push(t)
  }
  for(let [c,ts] of lines){
   ts.sort((a,b)=>a.y-b.y||a.x-b.x)
   let lastY=c.y,parts=[c.raw]
   for(let t of ts){if(t.y-lastY>.03)break;parts.push(t.s);lastY=t.y}
   c.raw=parts.join(' ').replace(/\s+/g,' ').slice(0,400)
  }
 }
 let data={}
 for(let c of pick.list)data[c.n]={n:c.n,page:c.page,x:c.x,y:c.y,raw:c.raw}
 return {data,start:pick.list[0].page,supp:runs.some(r=>r!==pick&&(r.supp||r.list.length>=3))||suppSeen}
}
const TEXT_STYLE={size:15,spacing:0,lh:1.3,width:32,bold:false,font:'sans',math:true}
const ARROW_STYLE={head:'end',width:1.6,size:12,bend:0,dash:false,math:true}
const FONTS={sans:'system-ui,-apple-system,"Segoe UI",sans-serif',serif:'Georgia,"Times New Roman",serif'}
function stored(k,base){try{return {...base,...JSON.parse(pref(k,'{}'))}}catch{return {...base}}}
const clamp01=v=>Math.min(1,Math.max(0,v))
const overlap=(a,b)=>Math.min(a[2],b[2])-Math.max(a[0],b[0])>-1.5&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>-1.5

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
 let gf=k=>{try{return item.getField(k)||''}catch{return ''}};p.journal=gf('publicationTitle');p.year=(gf('date').match(/\d{4}/)||[''])[0]
 let old=r.splitType,oldSize=r._state.splitSize,dead=false,interval,delay,queue=Promise.resolve(),armed=null,bound=new Map(),busy=false
 let draft=null,flash=null,focusList=[],zoomBefore=null,lastRight=false,lastSel='',linkCache=new Map(),destCache=new Map(),cites=null,view='',mapState={mine:true,ai:true,type:'all',focus:0}
 let host=html(doc,'div');host.id='sho-desk';host.style.cssText='position:fixed;bottom:12px;left:0;right:0;margin:0 auto;width:max-content;max-width:98vw;z-index:2147483600'
 doc.body.append(host)
 let root=host.attachShadow({mode:'open'})
 root.append(html(doc,'style',`
 :host{--bg:#ffffff;--bg2:#f2f4f4;--fg:#1b2225;--mut:#68757b;--line:#dde3e4;--acc:#0f766e;--accfg:#ffffff;--hi:#e6f4f1;--bad:#b42318;--shadow:0 10px 30px rgba(16,32,36,.16),0 1px 3px rgba(16,32,36,.08);color-scheme:light}
 @media (prefers-color-scheme:dark){:host{--bg:#1f2427;--bg2:#2a3034;--fg:#e8edef;--mut:#9aa7ad;--line:#394145;--acc:#4dc3b3;--accfg:#0c1f1c;--hi:#203a37;--bad:#ff8a7a;--shadow:0 10px 30px rgba(0,0,0,.5);color-scheme:dark}}
 *{box-sizing:border-box}
 section{font:13.5px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);padding:14px 16px;width:min(680px,94vw);max-height:66vh;overflow:auto;margin:0 auto 8px;user-select:text}
 section.wide{width:min(1180px,96vw);max-height:74vh}
 nav{display:flex;align-items:center;gap:1px;padding:4px;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow);flex-wrap:wrap;max-width:96vw;margin:0 auto;font:13px system-ui,-apple-system,"Segoe UI",sans-serif}
 nav .st{padding:0 10px 0 8px;color:var(--mut);max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
 nav .sep{width:1px;align-self:stretch;margin:5px 4px;background:var(--line)}
 button{font:inherit;color:inherit;background:transparent;border:1px solid transparent;border-radius:8px;padding:6px 10px;cursor:pointer;line-height:1.2}
 button:hover{background:var(--bg2)}
 button.primary{background:var(--acc);color:var(--accfg);font-weight:600}
 button.primary:hover{filter:brightness(1.07)}
 button.danger{color:var(--bad)}
 button.ghost{border-color:var(--line)}
 button.on{color:var(--acc);font-weight:600}
 button.mini{padding:1px 6px;font-size:12px;color:var(--mut)}
 input,textarea,select{font:inherit;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:7px 10px;min-width:0}
 input:focus,textarea:focus,select:focus{outline:2px solid color-mix(in srgb,var(--acc) 45%,transparent);outline-offset:0;border-color:var(--acc)}
 button:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
 nav input.quick{width:230px;margin:0 3px;padding:5px 9px;background:var(--bg2);border-color:transparent}
 h2{margin:0;font-size:15px;font-weight:650}h3{margin:12px 0 2px;font-size:14px;font-weight:650}p{margin:7px 0;white-space:pre-wrap;overflow-wrap:anywhere}
 .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:8px 0}.row.end{justify-content:flex-end}.grow{flex:1;min-width:220px}
 .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
 label{display:block;color:var(--mut);font-size:12.5px;margin:4px 0}input,textarea{display:block;width:100%;margin-top:3px}.row input,.row select{width:auto;margin-top:0}.row input.grow{width:auto}
 input[type=checkbox]{display:inline;width:auto;accent-color:var(--acc)}input[type=range]{padding:0;border:0;accent-color:var(--acc);background:transparent}
 textarea{resize:vertical;min-height:70px}small{display:block;color:var(--mut);margin:4px 0;font-size:12px}
 .sl{display:inline-block;width:146px;margin:0 8px 0 0}.sl b{float:right;font-weight:600;color:var(--fg);font-variant-numeric:tabular-nums}.sl input{width:100%;margin-top:2px}
 .ck{display:inline-flex;align-items:center;gap:6px;margin:4px 12px 4px 0;color:var(--fg)}.ck input{margin:0}
 .tg{border-color:var(--line);padding:4px 10px}.tg.on{background:var(--hi);border-color:var(--acc);color:var(--acc);font-weight:600}
 .syms{display:flex;flex-wrap:wrap;gap:2px;margin:6px 0}.sym{padding:2px 0;width:28px}
 .pop{position:fixed;width:350px;max-width:94vw;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);padding:10px 12px;font:13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}
 .pop textarea{min-height:42px;resize:none;font-size:14px;line-height:1.4}
 .phead{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px}.phead b{font-weight:650}.mut{color:var(--mut);font-size:12px}
 .strip{display:flex;gap:3px;align-items:center;flex-wrap:wrap;width:max-content;max-width:96vw;margin:0 auto 6px;padding:4px 6px 4px 12px;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow);font:13px system-ui,-apple-system,"Segoe UI",sans-serif}
 .strip b{font-weight:600;color:var(--mut);margin-right:4px}.chip{border:1px solid var(--line);border-radius:999px;padding:2px 9px;font-variant-numeric:tabular-nums}
 .tog{display:inline-flex;align-items:center;gap:5px;margin:0 8px 0 0;color:var(--fg)}.tog input{margin:0}
 .legend{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:var(--mut);margin:6px 0}.sw{display:inline-block;width:20px;height:0;vertical-align:middle;margin-right:5px}
 .dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:7px;vertical-align:baseline}
 .board{position:relative;margin-top:6px;--lanes:22px}
 .ref{display:grid;grid-template-columns:minmax(170px,27%) var(--lanes) 34px 1fr;align-items:start;padding:2px 0;border-radius:6px}
 .ref:hover{background:var(--bg2)}
 .no{padding:1px 8px 1px 0;text-align:right;color:var(--mut);font-variant-numeric:tabular-nums;border:0;border-radius:4px}
 .bd{padding:1px 6px 3px 2px;line-height:1.45}
 .cite{color:var(--fg);text-decoration:none;cursor:pointer}.cite:hover .ti,.cite:hover .jo{text-decoration:underline;text-underline-offset:2px}
 .ti{font-weight:600}.jo{font-style:italic}.vol{font-weight:600}
 .meta{display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12px;color:var(--mut)}.meta .tag{border:1px solid var(--line);border-radius:999px;padding:0 7px}
 .ov{position:absolute;inset:0;pointer-events:none;color:var(--fg)}
 .ln{position:absolute;pointer-events:auto;cursor:pointer;opacity:.85}.ln:hover{opacity:1}
 .memo{position:absolute;pointer-events:auto;text-align:right;font-size:13px;line-height:1.35;padding:0 10px 0 4px;white-space:pre-wrap;overflow-wrap:anywhere;outline:none;border-radius:4px;cursor:text}
 .memo:hover,.memo:focus{background:var(--bg2)}
 .memo:empty::before{content:'Add a note';color:var(--mut)}
 .quote{margin:-2px 0 8px 14px;padding-left:10px;border-left:2px solid var(--line);color:var(--mut);font-size:12.5px;white-space:pre-wrap}
 .use{font-size:12px;color:var(--mut);font-style:italic;margin:1px 0}
 `))
 function add(parent,tag,text,cls){let e=html(doc,tag,text,cls);parent.append(e);return e}
 let pane=add(root,'section'),pop=add(root,'div','','pop'),stripEl=add(root,'div','','strip'),bar=add(root,'nav')
 pane.hidden=true;pop.hidden=true;stripEl.hidden=true
 function btn(parent,label,fn,cls){
  let e=add(parent,'button',label,cls);e.addEventListener('click',ev=>{ev.stopPropagation();Promise.resolve().then(fn).catch(report)});return e
 }
 let status=add(bar,'span','Finding references…','st')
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
 function toggle(where,label,on,title){
  let b=add(where,'button',label,'tg'+(on?' on':''));b.checked=!!on;b.setAttribute('aria-pressed',String(!!on));if(title)b.title=title
  b.addEventListener('click',e=>{e.stopPropagation();b.checked=!b.checked;b.classList.toggle('on',b.checked);b.setAttribute('aria-pressed',String(b.checked));b.dispatchEvent(new doc.defaultView.Event('change'))})
  return b
 }
 function hidePane(){pane.hidden=true;pane.replaceChildren();view=''}
 function hidePop(){pop.hidden=true;pop.replaceChildren()}
 function hide(){hidePane();hidePop();if(draft){draft=null;redraw()}}
 function screen(title,keep=false,wide=false){
  armed=null;hidePop();if(!keep&&draft){draft=null;redraw()}
  pane.replaceChildren();pane.hidden=false;pane.scrollTop=0;pane.className=wide?'wide':'';view=title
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
 function refText(n){return refLine(p,n)}

 // ----- drawing on the PDF pages: plain ink, black on paper, white in dark mode -----
 function box(layer,g,css){
  let e=html(layer.ownerDocument,'div')
  e.style.cssText='position:absolute;'+['left','top','width','height'].filter(k=>g[k]!=null).map(k=>k+':'+(g[k]*100).toFixed(3)+'%;').join('')+css
  layer.append(e);return e
 }
 function draw(page,right){
  let num=+page.dataset.pageNumber,d=page.ownerDocument
  if(page.querySelector('.sho-ink'))return
  let layer=blend=>{let e=html(d,'div');e.className='sho-ink';e.style.cssText='position:absolute;inset:0;z-index:40;pointer-events:none;overflow:visible;container-type:size;'+(blend?'mix-blend-mode:difference;color:#fff;':'');page.append(e);return e}
  let ink=layer(true),ui=layer(false)
  let w100=(page.clientWidth||816)/(app(right?r._secondaryView:r._primaryView)?.pdfViewer?.currentScale||1),aspect=page.clientHeight&&page.clientWidth?page.clientHeight/page.clientWidth:1.294
  let u=px=>'calc('+(px*100/w100).toFixed(4)+'cqw)',TH='max(1px,'+u(.85)+')'
  let marks=allMarks()
  // reference links: thin brackets left of the numbers, memo written in the margin
  let lanes={},memoEnd={}
  for(let [a,index] of marks){
   if(kindOf(a)!=='link')continue
   let pts=markPoints(a).filter(t=>!!t.right===right&&t.page===num);if(!pts.length)continue
   let cols=colsOf(num),by=new Map(),ghost=a===draft?'opacity:.5;':''
   let edit=e=>{e.stopPropagation();e.preventDefault();if(a!==draft)linkEditor(index)}
   for(let t of pts){let k=cols.length?colIndex(cols,t.x):Math.round(t.x*4);by.has(k)?by.get(k).push(t):by.set(k,[t])}
   for(let [k,list] of by){
    list.sort((s,t)=>s.y-t.y)
    let lane=lanes[k]=(lanes[k]??-1)+1
    let edge=cols[k]?.min??Math.min(...list.map(t=>t.x))
    let x=Math.max(.003,edge-.008-lane*.007),cy=t=>t.n!=null&&!t.click?t.y-.0042:t.y
    let low=cy(list[0]),high=cy(list.at(-1)),first=a.nums[0],last=a.nums.at(-1)
    let tip=(a.label||fmtNums(a.nums,a.range))+(a.text?'  '+plainMath(a.text,a.math!==false):'')
    box(ink,{left:x,top:low,height:Math.max(0,high-low)},'min-height:1px;width:'+u(4)+';border-left:'+TH+' solid currentColor;pointer-events:auto;cursor:pointer;'+ghost).addEventListener('pointerdown',edit)
    for(let t of list){
     if(a.range&&a.auto&&t.n!==first&&t.n!==last)continue
     let arm=box(ink,{left:x,top:cy(t),width:Math.max(.004,t.x-x-.003)},'height:'+u(3)+';border-top:'+TH+' solid currentColor;pointer-events:auto;cursor:pointer;'+ghost)
     arm.title=tip;arm.addEventListener('pointerdown',edit)
    }
    if(a.range&&a.auto){
     if(!list.some(t=>t.n===first))box(ink,{left:x,top:Math.max(0,low-.014),height:.014},'border-left:'+TH+' dashed currentColor;'+ghost)
     if(!list.some(t=>t.n===last))box(ink,{left:x,top:high,height:.014},'border-left:'+TH+' dashed currentColor;'+ghost)
    }
    if(!a.text)continue
    let avail=k===0?x-.012:x-(edge-.03)
    if(avail>=.04){
     let fpx=8.5,cpl=Math.max(4,Math.floor(avail*w100/(fpx*.55))),lines=Math.ceil(plainMath(a.text).length/cpl)
     let top=Math.max(low-.0065,(memoEnd[k]??-1)+.004),h=lines*fpx*1.25/(w100*aspect)
     memoEnd[k]=top+h
     let m=box(ink,{top},'right:'+((1-x+.005)*100).toFixed(3)+'%;max-width:'+(avail*100).toFixed(3)+'%;text-align:right;font:400 '+u(fpx)+'/1.25 '+FONTS.sans+';white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:auto;cursor:pointer;'+ghost)
     m.append(fmtMath(d,a.text,a.math!==false));m.title=tip;m.addEventListener('pointerdown',edit)
    }else if(high-low>.02){
     let m=box(ink,{left:x,top:low},'max-height:'+((high-low)*100).toFixed(3)+'%;transform:translateX(calc(-100% - '+u(1.5)+'));writing-mode:vertical-rl;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:400 '+u(7.5)+'/1.1 '+FONTS.sans+';pointer-events:auto;cursor:pointer;'+ghost)
     m.textContent=plainMath(a.text,a.math!==false);m.title=tip;m.addEventListener('pointerdown',edit)
    }
   }
  }
  // text notes: just the words, as if written on the page
  for(let [a,index] of marks){
   if(kindOf(a)!=='text')continue
   let pt=a.points?.[0];if(!pt||!!pt.right!==right||pt.page!==num)continue
   let n=html(d,'div')
   n.append(fmtMath(d,a.text||(a===draft?'Type…':''),a.math!==false))
   n.style.cssText='position:absolute;left:'+pt.x*100+'%;top:'+pt.y*100+'%;max-width:'+(a.width||32)+'%;font:'+(a.bold?650:400)+' '+u(a.size||15)+'/'+(a.lh||1.3)+' '+(FONTS[a.font]||FONTS.sans)+';letter-spacing:'+(+a.spacing||0)+'em;white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:auto;cursor:'+(a===draft?'move':'pointer')+';'+(a===draft?'outline:1px dashed currentColor;outline-offset:4px;'+(a.text?'':'opacity:.55;'):'')
   n.title=a===draft?'Drag to move':'Click to edit · drag to move'
   n.addEventListener('pointerdown',e=>grab(e,n,a,index,page,right))
   ink.append(n)
  }
  // arrows
  let arrows=marks.filter(([a])=>kindOf(a)==='arrow'&&a.page===num&&!!a.right===right&&a.x2!=null)
  if(arrows.length){
   let H=1000*aspect
   let svg=d.createElementNS(SVGNS,'svg');svg.setAttribute('viewBox','0 0 1000 '+H.toFixed(1));svg.setAttribute('preserveAspectRatio','none')
   svg.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none';ink.append(svg)
   let sv=(tag,parent,att)=>{let e=d.createElementNS(SVGNS,tag);for(let k in att)e.setAttribute(k,att[k]);parent.append(e);return e},defs=sv('defs',svg,{})
   for(let [a,index] of arrows){
    let sw=Math.max(1,(+a.width||1.6)*1000/w100),id='sho-ah-'+num+'-'+(index<0?'d':index)
    let mk=sv('marker',defs,{id,viewBox:'0 0 10 10',refX:'8.5',refY:'5',markerWidth:'5',markerHeight:'5',orient:'auto-start-reverse',markerUnits:'strokeWidth'})
    sv('path',mk,{d:'M0,0 L10,5 L0,10 z',fill:'#fff'})
    let x1=a.x1*1000,y1=a.y1*H,x2=a.x2*1000,y2=a.y2*H,b=+a.bend||0,cx=(x1+x2)/2-(y2-y1)*b,cy=(y1+y2)/2+(x2-x1)*b
    let dd=b?'M'+x1+','+y1+' Q'+cx+','+cy+' '+x2+','+y2:'M'+x1+','+y1+' L'+x2+','+y2
    let line=sv('path',svg,{d:dd,fill:'none',stroke:'#fff','stroke-width':sw.toFixed(2),'stroke-linecap':'round'})
    if(a.dash)line.setAttribute('stroke-dasharray',(sw*3).toFixed(1)+' '+(sw*2.2).toFixed(1))
    if(a===draft)line.setAttribute('stroke-opacity','.6')
    if(a.head==='end'||a.head==='both')line.setAttribute('marker-end','url(#'+id+')')
    if(a.head==='start'||a.head==='both')line.setAttribute('marker-start','url(#'+id+')')
    let edit=e=>{if(e.button)return;e.stopPropagation();e.preventDefault();if(a!==draft&&index>=0)editArrow(index)}
    let hit=sv('path',svg,{d:dd,fill:'none',stroke:'transparent','stroke-width':Math.max(sw*5,14).toFixed(1)});hit.style.cssText='pointer-events:stroke;cursor:pointer'
    hit.addEventListener('pointerdown',edit)
    if(a.text){
     let mx=b?(.25*x1+.5*cx+.25*x2):(x1+x2)/2,my=b?(.25*y1+.5*cy+.25*y2):(y1+y2)/2,dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1
     let nx=-dy/len,ny=dx/len;if(ny>0||ny===0&&nx>0){nx=-nx;ny=-ny}
     let off=(a.size||12)*.9*1000/w100+sw
     let t=box(ink,{left:(mx+nx*off)/1000,top:(my+ny*off)/H},'transform:translate(-50%,-50%);font:500 '+u(a.size||12)+'/1.2 '+FONTS.sans+';white-space:pre;pointer-events:auto;cursor:pointer')
     t.append(fmtMath(d,a.text,a.math!==false));t.addEventListener('pointerdown',edit)
    }
   }
  }
  // selection focus highlight
  if(right&&flash&&Date.now()<flash.until)for(let t of flash.list)if(t.page===num&&t.y!=null){
   box(ui,extent(t),'background:#f6c34526;outline:'+u(1.6)+' solid #e8a317;border-radius:'+u(3)+';animation:shoPulse 1.1s ease-out 2').className='sho-pulse'
  }
 }
 function grab(e,el,a,index,page,right){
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
   if(a===draft){draft.points=[np];redraw();placePop(right,np.page,np.x,np.y);return}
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
    let key=e=>{if(e.key==='Escape'&&armed){armed=null;if(draft&&pane.hidden&&pop.hidden){draft=null;redraw()}msg('Cancelled')}}
    bound.set(d,{down,key});d.addEventListener('pointerdown',down,true);d.addEventListener('keydown',key,true)
    if(!d.getElementById('sho-style')){
     let s=d.createElementNS(XHTML,'style');s.id='sho-style'
     s.textContent='@keyframes shoPulse{0%{box-shadow:0 0 0 0 #e8a317a0}100%{box-shadow:0 0 0 1.1em #e8a31700}}@media (prefers-reduced-motion:reduce){.sho-pulse{animation:none!important}}'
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
  let back=view==='References'
  draft=null;armed=null;save(true);hide();redraw();msg('Saved · p. '+a.page)
  if(back)board()
 }
 // screen position of a point on a page, for the floating editor
 function screenOf(right,num,x,y){
  try{
   let win=(right?r._secondaryView:r._primaryView)?._iframeWindow,page=win?.document.querySelector('.page[data-page-number="'+num+'"]');if(!page)return null
   let pr=page.getBoundingClientRect(),sx=pr.left+x*pr.width,sy=pr.top+y*pr.height,cw=win
   for(let i=0;i<6&&cw&&cw!==doc.defaultView;i++){let fe=cw.frameElement;if(!fe)return null;let fr=fe.getBoundingClientRect();sx+=fr.left;sy+=fr.top;cw=cw.parent}
   return [sx,sy]
  }catch{return null}
 }
 function placePop(right,num,x,y){
  pop.hidden=false
  let W=doc.defaultView.innerWidth||1200,H=doc.defaultView.innerHeight||800,h=pop.offsetHeight||240,pw=pop.offsetWidth||350,pt=screenOf(right,num,x,y)
  let left=pt?Math.min(W-pw-8,Math.max(8,pt[0]-18)):(W-pw)/2,top=pt?(pt[1]+44+h<H-70?pt[1]+44:Math.max(8,pt[1]-h-14)):Math.max(8,H-h-90)
  pop.style.left=left+'px';pop.style.top=top+'px'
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
 function bibPage(n){return Object.values(p.anchors).some(a=>a.page===n)}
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
 function quickLink(text){
  let g=parseGroup(text),targets=g.range?[g.nums[0],g.nums.at(-1)]:g.nums
  if(targets.some(n=>!p.anchors[n])){linkEditor(undefined,text);return false}
  storeMark({kind:'link',nums:g.nums,range:g.range,label:fmtNums(g.nums,g.range),text:g.memo,page:app(r._primaryView).page,auto:true,points:[]})
  try{jump(p.anchors[g.nums[0]].page)}catch{}
  return true
 }
 function linkEditor(index,preset){
  let orig=index!=null&&index>=0?p.marks[index]:null
  screen(orig?'Edit link':'Link references')
  let line=field(pane,'References, then your note',orig?((orig.label||fmtNums(orig.nums,orig.range))+' '+(orig.text||'')).trim():preset||'','text','[1]-[5] same growth method    or    [1], [4], [8] compare T_c')
  let info=add(pane,'small','')
  function build(){
   let g=parseGroup(line.value)
   return {...(orig||{}),kind:'link',nums:g.nums,range:g.range,label:fmtNums(g.nums,g.range),text:g.memo,page:orig?.page||app(r._primaryView).page,auto:true,points:[]}
  }
  let need=a=>(a.range?[a.nums[0],a.nums.at(-1)]:a.nums).filter(n=>!p.anchors[n])
  function live(){
   try{
    let a=build(),miss=need(a)
    info.textContent=a.nums.length+' reference'+(a.nums.length>1?'s':'')+(a.range?', one bracket over the range':', a line to each entry')+(miss.length?'. Not found in the reference list: '+miss.join(', ')+'. Use Place manually.':'.')
    draft={...a,_i:orig?index:-1}
   }catch(e){info.textContent=line.value.trim()?e.message:'Type the numbers first, then the note.';draft=null}
   redraw()
  }
  function commit(){
   let a=build()
   if(orig&&!orig.auto&&orig.nums.join()===a.nums.join()){a.auto=false;a.points=orig.points}
   else{let miss=need(a);if(miss.length)throw Error('Not found in the reference list: '+miss.join(', ')+'. Use Place manually.')}
   draft=null;storeMark(a,index);let t=p.anchors[a.nums[0]];if(t&&a.auto)try{jump(t.page)}catch{}
  }
  line.addEventListener('input',live)
  line.addEventListener('keydown',e=>{
   if(e.key==='Enter'){e.preventDefault();try{commit()}catch(err){info.textContent=err.message}}
   else if(e.key==='Escape'){e.preventDefault();hide()}
  })
  let row=add(pane,'div','','row end')
  btn(row,'Cancel',hide)
  if(orig)btn(row,'Delete',()=>{if(w.confirm('Delete this link?')){draft=null;p.marks.splice(index,1);delete p.map;save(true);hide();redraw()}},'danger')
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
  },'ghost')
  btn(row,'Save link',commit,'primary')
  add(pane,'small','A dash draws one bracket over the range; commas draw a line to each entry. The bracket and your note appear beside the reference list on the right page and in References.')
  live();line.focus()
 }

 // ----- text notes: a small editor next to the spot, the words appear on the page -----
 function textTool(){
  hide();msg('Click where you want to write · Esc cancels')
  armed=pt=>{armed=null;draft={kind:'text',text:'',...stored('textStyle',TEXT_STYLE),nums:[],page:pt.page,points:[pt],_i:-1};textEditor(null)}
 }
 function editText(index){let a=p.marks[index];draft={...TEXT_STYLE,...a,kind:'text',points:[...a.points],_i:index};textEditor(index)}
 function textEditor(index){
  hidePane();pop.replaceChildren()
  let a=draft,head=add(pop,'div','','phead');add(head,'b',index!=null?'Edit note':'Write a note');add(head,'span','Ctrl+Enter saves','mut')
  let input=add(pop,'textarea');input.rows=2;input.value=a.text||'';input.placeholder='B_1g, k_F, cm^-1, alpha, Delta_0, ->'
  let grow=()=>{input.style.height='auto';input.style.height=Math.min(170,(input.scrollHeight||40)+2)+'px'}
  let r1=add(pop,'div','','row'),size=slider(r1,'Size ',a.size,8,52,1,''),sp=slider(r1,'Spacing ',a.spacing,-.05,.4,.01,'')
  let r2=add(pop,'div','','row'),lh=slider(r2,'Line ',a.lh,1,2,.05,''),wd=slider(r2,'Width ',a.width,10,80,1,'%')
  let r3=add(pop,'div','','row'),bold=toggle(r3,'Bold',a.bold),serif=toggle(r3,'Serif',a.font==='serif'),math=toggle(r3,'Math',a.math!==false,'Format B_1g, alpha and -> as you type'),symB=add(r3,'button','αβ ∂','tg')
  let syms=add(pop,'div','','syms');syms.hidden=true
  symB.title='Symbols';symB.addEventListener('click',e=>{e.stopPropagation();syms.hidden=!syms.hidden;symB.classList.toggle('on',!syms.hidden)})
  for(let s of 'α β γ δ Δ ε θ λ μ ν π ρ σ τ φ χ ψ ω Γ Λ Σ Ω ℏ ∇ ∂ ∞ ± × · ≈ ∝ ≤ ≥ ≠ → ↔ ⇒ ↑ ↓ ° Å ⊥ ∥ ⟨ ⟩'.split(' '))btn(syms,s,()=>insert(s),'sym').title='Insert '+s
  function sync(){
   Object.assign(draft,{text:input.value,size:+size.value,spacing:+sp.value,lh:+lh.value,width:+wd.value,bold:bold.checked,font:serif.checked?'serif':'sans',math:math.checked})
   grow();redraw()
  }
  function insert(s){
   let i=input.selectionStart??input.value.length,j=input.selectionEnd??i
   input.value=input.value.slice(0,i)+s+input.value.slice(j);input.focus();input.selectionStart=input.selectionEnd=i+s.length;sync()
  }
  for(let e of [input,size,sp,lh,wd,bold,serif,math]){e.addEventListener('input',sync);e.addEventListener('change',sync)}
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
  let act=add(pop,'div','','row end')
  btn(act,'Move',()=>{pop.hidden=true;msg('Click the new spot');armed=pt=>{armed=null;draft.points=[pt];redraw();placePop(pt.right,pt.page,pt.x,pt.y);input.focus()}},'ghost')
  if(index!=null)btn(act,'Delete',()=>{if(w.confirm('Delete this note?')){draft=null;p.marks.splice(index,1);save(true);hide();redraw()}},'danger')
  btn(act,'Cancel',hide)
  btn(act,'Save',commit,'primary')
  sync();let pt=a.points[0];placePop(!!pt.right,pt.page,pt.x,pt.y);input.focus()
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
  hidePane();pop.replaceChildren()
  let a=draft,head=add(pop,'div','','phead');add(head,'b',index!=null?'Edit arrow':'Arrow');add(head,'span','Enter saves','mut')
  let label=add(pop,'input');label.value=a.text||'';label.placeholder='Label in the middle (optional): Γ -> M, same k_F'
  let ends=add(pop,'div','','row'),heads={}
  for(let [v,t,tt] of [['end','→','One end'],['both','↔','Both ends'],['start','←','Start'],['none','—','Line only']]){let b=btn(ends,t,()=>{draft.head=v;paintHeads();redraw()},'tg');b.title=tt;heads[v]=b}
  let paintHeads=()=>{for(let [v,b] of Object.entries(heads))b.classList.toggle('on',draft.head===v)};paintHeads()
  let r1=add(pop,'div','','row'),wd=slider(r1,'Width ',a.width,.5,6,.1,''),size=slider(r1,'Label ',a.size,8,28,1,'')
  let r2=add(pop,'div','','row'),bend=slider(r2,'Curve ',a.bend||0,-.6,.6,.05,''),dash=toggle(r2,'Dashed',a.dash),math=toggle(r2,'Math',a.math!==false)
  function sync(){Object.assign(draft,{text:label.value,width:+wd.value,size:+size.value,bend:+bend.value,dash:dash.checked,math:math.checked});redraw()}
  for(let e of [label,wd,size,bend,dash,math]){e.addEventListener('input',sync);e.addEventListener('change',sync)}
  function commit(){
   let m={...draft,text:draft.text.trim()};delete m._i
   setPref('arrowStyle',JSON.stringify(Object.fromEntries(Object.keys(ARROW_STYLE).map(k=>[k,m[k]]))))
   draft=null;storeMark(m,index)
  }
  label.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();try{commit()}catch(err){msg(err.message)}}else if(e.key==='Escape'){e.preventDefault();hide()}})
  let act=add(pop,'div','','row end')
  btn(act,'Swap ends',()=>{Object.assign(draft,{x1:draft.x2,y1:draft.y2,x2:draft.x1,y2:draft.y1});redraw()},'ghost')
  btn(act,'Redraw',()=>{let keep={...draft};pop.hidden=true;arrowTool(keep)},'ghost')
  if(index!=null)btn(act,'Delete',()=>{if(w.confirm('Delete this arrow?')){draft=null;p.marks.splice(index,1);save(true);hide();redraw()}},'danger')
  btn(act,'Cancel',hide)
  btn(act,'Save',commit,'primary')
  sync();placePop(!!a.right,a.page,(a.x1+a.x2)/2,Math.max(a.y1,a.y2));label.focus()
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
  screen('Notes')
  if(!p.marks.length)add(pane,'p','Use Text, Arrow or Link to make your first note.')
  p.marks.forEach((a,i)=>{
   let k=kindOf(a),row=add(pane,'div','','row')
   btn(row,'Edit',()=>editMark(i),'ghost')
   btn(row,'p. '+a.page,()=>{goMark(a);hide()},'ghost')
   let t=add(row,'span');t.style.cssText='flex:1;overflow-wrap:anywhere'
   t.append(doc.createTextNode(k==='link'?a.label+'  ':k==='arrow'?'Arrow  ':''),fmtMath(doc,a.text||'',a.math!==false))
  })
 }

 // ----- references: detected list with links and your notes on the left -----
 function refNumbers(){return [...new Set([...Object.keys(p.refs),...Object.keys(p.anchors)].map(Number))].filter(n=>n>0).sort((a,b)=>a-b)}
 async function rescan(quiet){
  if(!quiet)msg('Reading the reference list…')
  let info=await scan(pdf,()=>dead);if(dead)return
  let manual=Object.fromEntries(Object.entries(p.anchors).filter(([,a])=>a.click))
  p.anchors={...info.data,...manual}
  for(let [n,a] of Object.entries(info.data)){let r=p.refs[n]??={};r.raw=a.raw}
  let used=new Set(p.marks.flatMap(a=>kindOf(a)==='link'?a.nums:[]).map(String))
  for(let n of Object.keys(p.refs))if(!p.anchors[n]&&!used.has(n)&&!Object.keys(p.refs[n]).some(k=>k!=='raw'&&p.refs[n][k]))delete p.refs[n]
  if(info.start)p.refPage=info.start
  p.scanVersion=SCAN_V;p.supp=!!info.supp;cites=null
  save(true);redraw();msg(Object.keys(info.data).length+' references'+(p.refPage?' · p. '+p.refPage:''))
  if(view==='References')board()
 }
 async function findDOIs(note){
  if(busy)throw Error('Another task is still running.')
  let nums=refNumbers().filter(n=>!p.refs[n]?.doi&&cleanRaw(p.refs[n]?.raw||'').length>12),hit=0,done=0
  if(!nums.length){note.textContent='Every reference already has a DOI, or there is nothing to look up.';return}
  busy=true
  try{
   for(let n of nums){
    if(dead||view!=='References')break
    note.textContent='Looking up '+(++done)+' of '+nums.length+' on Crossref…'
    let r=p.refs[n]??={},g=parseRef(r.raw||'')
    let found=crossrefMatch(await crossref(g.raw),g)
    if(found){r.doi=found.doi;r.cr=found.cr;hit++}
    await wait(150)
   }
  }catch(e){note.textContent=e.message;busy=false;save(true);return}
  busy=false;save(true);msg(hit+' DOIs found')
  if(view==='References'){board();let st=pane.querySelector('small.status');if(st)st.textContent=hit+' of '+nums.length+' matched on Crossref. Entries without a DOI link to a Google Scholar search.'}
 }
 function board(){
  screen('References',false,true)
  let top=add(pane,'div','','row')
  let q=add(top,'input','','grow');q.placeholder='[1]-[5] note   or   [1], [4], [8] note, then Enter';q.setAttribute('aria-label','Link references')
  let note
  q.addEventListener('keydown',e=>{if(e.key!=='Enter')return;e.preventDefault();try{if(quickLink(q.value))pane.querySelector('input.grow')?.focus()}catch(err){note.textContent=err.message}})
  btn(top,'Find DOIs',()=>findDOIs(note),'ghost').title='Look up each entry on Crossref to add its DOI, title and journal'
  btn(top,'Rescan PDF',()=>rescan(),'ghost')
  let zoom=check(top,'Zoom on follow',pref('focusZoom',true));zoom.title='When you select a sentence on the left, zoom the right page into the cited entry'
  zoom.addEventListener('change',()=>setPref('focusZoom',zoom.checked))
  note=add(pane,'small','','status')
  let nums=refNumbers(),found=Object.keys(p.anchors).length
  note.textContent=found?found+' references found'+(p.refPage?' from p. '+p.refPage:'')+(p.supp?'. Supplementary references are left out.':'.')+' Click a number to show it in the PDF, a citation to open it.':''
  if(!nums.length){add(pane,'p','No numbered reference list found. Open the bibliography on the right and choose Rescan PDF, or use Link → Place manually.');return}
  let wrap=add(pane,'div','','board'),rows=new Map()
  for(let n of nums){
   let i=refInfo(p,n),r=p.refs[n]||{},row=add(wrap,'div','','ref')
   add(row,'div','','mc');add(row,'div','','lc')
   let no=btn(row,String(n),()=>{let a=p.anchors[n];if(a)return focusRefs([{...a,n}])},'no');no.title=p.anchors[n]?'Show in the PDF':'Not located in the PDF'
   let bd=add(row,'div','','bd'),cite=add(bd,'a','','cite')
   cite.href=refURL(i);cite.title=i.doi?'Open https://doi.org/'+i.doi:'Search Google Scholar'
   cite.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();Zotero.launchURL(cite.href)})
   let src=[i.journal&&['jo',i.journal],i.volume&&['vol',' '+i.volume],i.pages&&['',', '+i.pages],i.year&&['',' ('+i.year+')']].filter(Boolean)
   if(i.authors||i.title||i.journal){
    if(i.authors)add(cite,'span',i.authors,'au')
    if(i.title)add(cite,'span',(i.authors?'. ':'')+i.title,'ti')
    if(src.length){cite.append(doc.createTextNode(i.authors||i.title?(i.title?'. ':', '):''));for(let [c,t] of src)add(cite,'span',t,c)}
   }else cite.textContent=i.raw||'Reference '+n
   let use=p.ai?.uses?.[n]
   if(use){let u=add(bd,'div','In this paper: '+use.text,'use');if(use.page)btn(u,'p. '+use.page,()=>jump(use.page,false),'mini')}
   let meta=add(bd,'div','','meta')
   if(i.doi)add(meta,'span','DOI','tag')
   for(let k of ['first','pi','material','technique','conditions'])if(r[k])add(meta,'span',(k==='pi'?'PI ':k==='first'?'First ':'')+r[k],'tag')
   btn(meta,'Edit',()=>editRef(n),'mini')
   rows.set(n,{row,no})
  }
  let ov=add(wrap,'div','','ov')
  layoutBoard(wrap,ov,rows)
 }
 function layoutBoard(wrap,ov,rows){
  ov.replaceChildren()
  let order=[...rows.keys()],idx=new Map(order.map((n,i)=>[n,i]))
  let groups=p.marks.map((a,i)=>[a,i]).filter(([a])=>kindOf(a)==='link').map(([a,i])=>{
   let ns=a.nums.filter(n=>idx.has(n));if(!ns.length)return null
   return {a,i,ns,top:Math.min(...ns.map(n=>idx.get(n))),bot:Math.max(...ns.map(n=>idx.get(n)))}
  }).filter(Boolean).sort((x,y)=>x.top-y.top||(x.bot-x.top)-(y.bot-y.top))
  let ends=[]
  for(let g of groups){let l=ends.findIndex(e=>e<g.top);if(l<0){l=ends.length;ends.push(g.bot)}else ends[l]=g.bot;g.lane=l}
  wrap.style.setProperty('--lanes',(Math.max(1,ends.length)*11+12)+'px')
  let first=rows.get(order[0]),mc=first.row.children[0],lc=first.row.children[1]
  let memoR=mc.offsetLeft+mc.offsetWidth,laneR=lc.offsetLeft+lc.offsetWidth,numL=first.no.offsetLeft+4
  let yOf=n=>{let {row,no}=rows.get(n);return row.offsetTop+no.offsetTop+Math.min(no.offsetHeight||20,22)/2}
  let line=(css,g)=>{let e=add(ov,'div','','ln');e.style.cssText=css;e.title=(g.a.label||'')+(g.a.text?'  '+plainMath(g.a.text):'');e.addEventListener('click',ev=>{ev.stopPropagation();linkEditor(g.i)});return e}
  let H=(x,y,wd,op='')=>'left:'+x+'px;top:'+(y-4)+'px;width:'+Math.max(1,wd)+'px;height:9px;background:linear-gradient(currentColor,currentColor) center/100% 1px no-repeat;'+op
  let V=(x,y1,y2)=>'left:'+(x-4)+'px;top:'+y1+'px;width:9px;height:'+Math.max(1,y2-y1)+'px;background:linear-gradient(currentColor,currentColor) center/1px 100% no-repeat'
  let used=[]
  for(let g of groups){
   let a=g.a,x=laneR-7-g.lane*11,ys=g.ns.map(yOf),y1=Math.min(...ys),y2=Math.max(...ys)
   line(V(x,y1,y2),g)
   for(let n of g.ns){if(a.range&&n!==a.nums[0]&&n!==a.nums.at(-1))continue;line(H(x,yOf(n),numL-x),g)}
   let my=y1
   for(let k=0;k<40;k++){let hit=used.find(([s,e])=>my-9<e&&my+9>s);if(!hit)break;my=hit[1]+11}
   if(my>y2+2)line(V(x,y2,my),g).style.opacity='.4'
   line(H(memoR-8,my,x-memoR+8,'opacity:.45'),g)
   let memo=add(ov,'div','','memo');memo.style.cssText='left:0;width:'+Math.max(60,memoR-8)+'px;top:'+(my-9)+'px'
   try{memo.contentEditable='plaintext-only'}catch{memo.contentEditable='true'}
   if(memo.contentEditable!=='plaintext-only')memo.contentEditable='true'
   memo.title='Click to write. Enter saves.'
   let show=()=>memo.replaceChildren(fmtMath(doc,a.text||'',a.math!==false))
   show()
   memo.addEventListener('focus',()=>{memo.textContent=a.text||''})
   memo.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();memo.blur()}else if(e.key==='Escape'){e.preventDefault();memo.textContent=a.text||'';memo.blur()}})
   memo.addEventListener('blur',()=>{let t=(memo.textContent||'').trim();if(t!==(a.text||'')){a.text=t;save(true);redraw()}show()})
   used.push([my-9,my-9+Math.max(18,memo.offsetHeight||18)])
  }
 }
 function editRef(n){
  if(!Number.isInteger(n)||n<1||n>9999)throw Error('Choose a reference number between 1 and 9999.')
  let a=p.refs[n]||{},i=refInfo(p,n);screen('Reference ['+n+']')
  if(a.raw)add(pane,'p',cleanRaw(a.raw)).style.color='var(--mut)'
  let grid=add(pane,'div','','grid'),inputs={}
  for(let [k,name] of Object.entries(fields))inputs[k]=field(grid,name,a[k],'text',({title:i.title,journal:i.journal,year:i.year,first:i.first,material:'Bi2212-OP78',technique:'Time-resolved ARPES',conditions:'10 K, 70 meV pump'})[k]||'')
  let doiIn=field(pane,'DOI',a.doi||'','text','10.1103/…')
  let row=add(pane,'div','','row end')
  btn(row,'Back',board)
  btn(row,'Delete entry',()=>{if(p.marks.some(a=>kindOf(a)==='link'&&a.nums.includes(n)))throw Error('Remove linked marks first.');if(w.confirm('Delete this reference entry?')){delete p.refs[n];delete p.map;save(true);board()}},'danger')
  btn(row,'Save',()=>{for(let k in inputs)a[k]=inputs[k].value.trim();a.doi=doiIn.value.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//,'');p.refs[n]=a;delete p.map;save(true);board()},'primary')
 }

 // ----- map -----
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
 // main text before the reference list, with linked citations written as [n]
 async function bodyText(){
  let parts=[],last=Math.min(pdf.numPages,p.refPage||pdf.numPages)
  for(let i=1;i<=last&&!dead;i++){
   let obj=await pdf.getPage(i),page=obj.wrappedJSObject||obj,vp=page.getViewport({scale:1}),c=await page.getTextContent(),items=(c.wrappedJSObject||c).items
   let cut=i===last?Math.min(1.01,...Object.values(p.anchors).filter(a=>a.page===i).map(a=>a.y))-.02:1.01
   let links=[];try{links=await pageLinks(i)}catch{}
   let res=[];for(let L of links){let loc=await resolveDest(L.dest),n=loc&&refAt(loc);if(n!=null)res.push({rect:L.rect,n,used:false})}
   let out=''
   for(let j=0;j<items.length;j++){
    let it=items[j];if(!it||it.str==null)continue
    let x=it.transform[4],y=it.transform[5],v=vp.convertToViewportPoint(x,y);if(v[1]/vp.height>cut)continue
    let s=it.str,h=Math.abs(it.height||it.transform[3]||8),wd=it.width||0
    let hits=res.filter(L=>!L.used&&Math.min(x+wd,L.rect[2])-Math.max(x,L.rect[0])>-.5&&Math.min(y+h,L.rect[3])-Math.max(y-.25*h,L.rect[1])>0)
    if(hits.length){
     hits.forEach(L=>L.used=true)
     let ns=[...new Set(hits.map(L=>L.n))],t=s.trim()
     if(!textCites(s).length){
      if(/^[\d\s,;–—−\-]+$/.test(t)){let exp=[];try{exp=citations(t)}catch{};s=' ['+[...new Set([...exp,...ns])].sort((a,b)=>a-b).join(', ')+'] '}
      else s=s+' ['+ns.sort((a,b)=>a-b).join(', ')+'] '
     }
    }
    out+=s+(it.hasEOL?'\n':'')
   }
   parts.push('[[page '+i+']]\n'+out.replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim())
  }
  return parts.join('\n\n')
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
   note.textContent='Collecting the main text…'
   let body=await bodyText()
   cites??=await citeIndex()
   let pages=(body.match(/\[\[page \d+\]\]/g)||[]).length
   note.textContent='Claude is reading '+pages+' page'+(pages===1?'':'s')+' of main text and '+nums.length+' references. This can take a minute or two.'
   let model=String(pref('model','claude-sonnet-5-6')).trim()||'claude-sonnet-5-6'
   let raw=await askClaude(key,model,AI_SYSTEM,aiPrompt(p,nums,body,cites))
   p.ai=cleanAI(raw,nums,model,body)
   note.textContent='Looking up newer papers that cite this one…';p.ai.followUps=await followUps(p.doi)
   if(!p.ai.relations.length&&!p.ai.clusters.length)throw Error('Claude found no supported relations for this paper.')
   mapState.ai=true;save(true);busy=false;mapScreen()
   let bad=p.ai.relations.filter(x=>x.verified===false).length
   msg('AI map · '+p.ai.relations.length+' relations'+(bad?' · '+bad+' unconfirmed':''))
  }catch(e){note.textContent=e.message}finally{busy=false}
 }
 function mapScreen(){
  screen('Reference map')
  let row=add(pane,'div','','row')
  btn(row,p.map?'Rebuild my links':'Build my links',()=>{p.map=graphData(p);save(true);mapScreen()},'primary')
  let note
  btn(row,p.ai?'Read again with Claude':'Read the paper with Claude',()=>generateAI(note),'ghost').title='Claude reads the main text and connects the references the paper discusses together, quoting the passage for each link'
  let model=add(row,'input');model.value=pref('model','claude-sonnet-5-6');model.title='Claude model used for AI relations';model.setAttribute('aria-label','Claude model')
  model.style.width='170px'
  model.addEventListener('change',()=>setPref('model',model.value.trim()||'claude-sonnet-5-6'))
  if(claudeKey||pref('apiKey',''))btn(row,'Forget API key',()=>{claudeKey='';setPref('apiKey','');mapScreen()})
  if(p.ai)btn(row,'Delete AI map',()=>{if(w.confirm('Delete the AI relations for this paper? Your own links stay.')){delete p.ai;save(true);mapScreen()}},'danger')
  note=add(pane,'small','')
  if(!p.map&&!p.ai){add(pane,'p','Build my links draws the groups you marked. Read the paper with Claude sends the main text and reference list to Claude, which connects the references the way the paper discusses them and quotes the passage behind each connection. Its map is a separate layer you can switch on and off.');return}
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
  if(!p.ai)add(pane,'small','Key findings, the AI reference themes and Read next come from Map \u2192 Read the paper with Claude. Run it once, then rebuild the preview.')
  let figHead=add(pane,'div','','row');add(figHead,'strong','Figures').style.flex='1';btn(figHead,'Refresh figures',()=>paintFigures(),'ghost')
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
  let withMap=check(pane,'Include reference link map (AI themes and my links)',p.withMap!==false)
  let withAI=check(pane,'Include AI-suggested relations (labelled as AI)',false);withAI.disabled=!p.ai?.relations?.length
  let include=check(pane,'Include reference index',p.includeRefs===true)
  add(pane,'small','Only the title, the text below, the selected figures and the options you tick are public. Daily entries stay private. Your linked groups and their notes appear in the text below so you can edit or remove them first. The link map is drawn from the numbered annotation lines, so edits there change it.')
  let preview=field(pane,'Public review preview \u00b7 edit before publishing','','area')
  preview.style.minHeight='220px'
  let mapBox=add(pane,'div'),mapT
  function paintMap(){
   mapBox.replaceChildren();if(!withMap.checked)return
   let svg=groupMap(parseDraft(preview.value).groups);if(!svg)return
   try{let d=new doc.defaultView.DOMParser().parseFromString(svg,'image/svg+xml').documentElement;mapBox.append(doc.importNode(d,true))}catch(e){Zotero.debug('SHO map preview '+e)}
  }
  withMap.onchange=()=>{p.withMap=withMap.checked;save();paintMap()}
  function refresh(){preview.value=summarize(p,include.checked);paintMap()}
  let customized=p.publicDraft!==undefined
  if(customized)preview.value=p.publicDraft;else refresh()
  paintMap()
  preview.oninput=()=>{customized=true;p.publicDraft=preview.value;save();clearTimeout(mapT);mapT=setTimeout(paintMap,400)}
  function rebuild(){customized=false;delete p.publicDraft;refresh();save()}
  include.onchange=()=>{if(customized&&!w.confirm('Replace edited preview with the current summary, AI draft and links?')){include.checked=!include.checked;return}p.includeRefs=include.checked;rebuild()}
  summary.oninput=()=>{p.summary=summary.value;if(!customized)refresh();save()}
  btn(pane,'Rebuild preview from summary, Claude reading and my links',()=>{if(!customized||w.confirm('Replace your edited preview?'))rebuild()},'ghost')
  add(pane,'small','An edited preview is saved separately. Rebuild to pick up a new Claude reading or new links.')
  let row=add(pane,'div','','row'),result=add(pane,'p')
  async function submit(final){
   if(busy)return
   let text=preview.value.trim()
   if(final&&!text){result.textContent='Write a summary or read the paper with Claude first.';return}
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
     await publish(token,p,text,{map:withMap.checked,ai:withAI.checked?p.ai:null,figures:figs})
     result.textContent=missing?'Published, but '+missing+' figure image(s) were not rendered yet. Open them once in the PDF and publish again.':'Published. GitHub Pages may take a few minutes to rebuild.'
     btn(row,'View review',()=>Zotero.launchURL('https://'+owner+'.github.io/reviews/sho-'+id+'/'),'ghost')
    }
   }catch(e){result.textContent='Local draft saved. '+e.message+' Retry when connected.'}finally{busy=false}
  }
  btn(row,'Generate & publish publicly',()=>submit(true),'primary')
  btn(row,'Sync private log',()=>submit(false),'ghost')
  btn(row,token?'Disconnect':'Connect GitHub',async()=>{if(token)token='';else await connect();review()},'ghost')
  btn(row,'Open private panel',()=>{if(!owner)throw Error('Connect GitHub first.');Zotero.launchURL('https://'+owner+'.github.io/research-log/')},'ghost')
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
 let sep=()=>add(bar,'span','','sep')
 sep()
 btn(bar,'Text',textTool).title='Click a spot on either page and write'
 btn(bar,'Arrow',()=>arrowTool()).title='Drag on a page to draw an arrow'
 btn(bar,'Link',()=>linkEditor()).title='Group references: [1]-[5] note or [1], [4], [8] note'
 let quick=add(bar,'input','','quick');quick.placeholder='[1]-[5] note, then Enter';quick.setAttribute('aria-label','Link references')
 quick.addEventListener('keydown',e=>{
  if(e.key!=='Enter')return
  e.preventDefault()
  try{if(quickLink(quick.value)||view==='Link references')quick.value=''}catch(err){msg(err.message)}
 })
 sep()
 for(let [name,fn,tt] of [['References',board,'Reference list with your links and notes'],['Notes',marks,'All notes, links and arrows'],['Map',mapScreen,'Reference map'],['Review',review,'Daily log and public review']])btn(bar,name,fn).title=tt
 sep()
 let follow=btn(bar,'',()=>{setPref('autoFocus',!pref('autoFocus',true));paintFollow()})
 function paintFollow(){let on=pref('autoFocus',true);follow.textContent=on?'Follow on':'Follow off';follow.className=on?'on':'';follow.title='When on, selecting a sentence on the left shows its cited references on the right'}
 paintFollow()
 btn(bar,'×',()=>{if(armed){armed=null;if(draft&&pane.hidden&&pop.hidden){draft=null;redraw()}msg('Cancelled')}else close()}).title='Cancel, or close SHO'
 interval=setInterval(tick,500)
 for(let i=0;i<90&&!app(r._secondaryView)?.pdfDocument;i++)await wait(100)
 if(dead)return
 if(!Object.keys(p.anchors).length||p.scanVersion!==SCAN_V)await rescan(true).catch(e=>Zotero.debug('SHOscan '+e+' '+e?.stack))
 if(dead)return
 p.refPage=p.refPage||pdf.numPages
 await wait(300);if(dead)return
 jump(p.refPage);msg(Object.keys(p.anchors).length+' references · p. '+p.refPage);tick();save()
}
