const fs=require('fs'),vm=require('vm'),assert=require('assert')
const ctx={console,TextEncoder,TextDecoder,btoa:s=>Buffer.from(s,'binary').toString('base64'),atob:s=>Buffer.from(s,'base64').toString('binary')}
vm.createContext(ctx);vm.runInContext(fs.readFileSync(__dirname+'/../bootstrap.js','utf8'),ctx)
const R=n=>{let o=[];for(const x of n)if(Array.isArray(x)){for(let i=x[0];i<=x[1];i++)o.push(i)}else o.push(x);return o}
const themes=[
 ['Cuprate background and ARPES technique',R([[1,8],[15,27]]),'Introduces cuprates, d-wave superconducting gap, the pseudogap and improvements in ARPES.'],
 ['Momentum, temperature and doping dependence of gaps',R([9,10,11,[28,36],38,46,47,48,52,53,60,68,69,70,74,77]),'Gaps show a nodal-antinodal dichotomy, with antinodal gaps persisting above Tc and deviating from d-wave.'],
 ['Superconducting fluctuations and one-gap debate',R([37,39,43,44,45,49,50,56,57,59,[62,67],71,72,75,[120,126],[153,158]]),'Preformed pairing is an alternative explanation of the antinodal pseudogap and Fermi arc, still unresolved.'],
 ['Distinct broken-symmetry pseudogap order',R([12,13,40,41,51,79,81,84,88,91,95,97,101,103,108,114,115,118,119]),'Spectroscopy, optics and scattering indicate a phase transition at T* into an order distinct from superconductivity.'],
 ['Distinct ground states within the dome',R([14,54,[127,142]]),'Doping evolution of nodal gaps suggests boundaries near p=0.19 and possibly p=0.076.'],
 ['Phase competition and re-entrant phase diagram',R([61,78,93,102,107,109,110,112,[143,152]]),'Superconductivity suppresses the pseudogap order below Tc, reconciling conflicting T* endpoints.'],
]
const refs={};for(let n=1;n<=158;n++)refs[n]={raw:n===53?'Vishik, I. M. et al. Phase competition in trisected superconducting dome. PNAS 109, 18332 (2012)':'Author '+n}
const p={id:'a'.repeat(64),title:'Energy gaps in high-transition-temperature cuprate superconductors',authors:'Hashimoto et al.',journal:'Nature Physics',year:'2014',doi:'10.1038/nphys3009',refs,
 marks:[{page:3,nums:[1,7,12],text:'Compare pump energies.\nUseful for my Tr-ARPES pump-energy scan.',label:'[1], [7], [12]'},{page:5,nums:[],text:'plain memo, not a group'}],
 summary:'A review of how ARPES separates the pseudogap from superconductivity in Bi2212.',
 ai:{keyFindings:['The antinodal gap persists above Tc and deviates from a simple d-wave form (Fig. 2).','A phase transition at T* points to a pseudogap order distinct from superconductivity (Fig. 4).','Superconductivity and the pseudogap compete, giving a re-entrant phase diagram below Tc (Fig. 6).'],
  themes:themes.map(([title,refs,summary])=>({title,refs,summary})),
  readNext:[{ref:53,label:'Vishik et al., PNAS 2012',why:'Source of the p = 0.076 and 0.19 boundaries; closest to your Bi2212 doping work.'}],
  followUps:[{title:'Direct spectroscopic evidence for phase competition between the pseudogap and superconductivity',cite:'Hashimoto et al., Nature Materials, 2015, 400 citations',doi:'10.1038/nmat4116'}]}}
let n=0;const t=(name,fn)=>{fn();n++;console.log('ok',name)}
let draft
t('draft has key findings, combined numbered list, read next — and no reference dump',()=>{
 draft=ctx.draftText(p)
 assert.ok(draft.includes('## Key findings')&&draft.includes('## Reference annotations (AI generated & by myself)')&&draft.includes('## Read next'))
 assert.ok(/^1\. Cuprate background and ARPES technique \[1\] \[2\]/m.test(draft))
 assert.ok(/^7\. Compare pump energies\. \[1\] \[7\] \[12\] Useful for my Tr-ARPES pump-energy scan\. \(mine, p\. 3\)$/m.test(draft),draft)
 assert.ok(!/\[9\] \u2014/.test(draft)&&!draft.includes('REFERENCE INDEX')&&!draft.includes('plain memo'))
 assert.ok(draft.includes('- [53] Vishik et al., PNAS 2012 \u2014')&&draft.includes('Newer: Direct spectroscopic evidence'))
})
t('parse the (edited) draft back into groups',()=>{
 const {groups,blocks}=ctx.parseDraft(draft)
 assert.strictEqual(groups.length,7)
 assert.strictEqual(groups[1].title,'Momentum, temperature and doping dependence of gaps')
 assert.strictEqual(groups[0].nums.length,21); assert.strictEqual(groups[2].nums.length,32)
 assert.ok(groups[0].tag==='AI'&&!groups[0].mine&&groups[6].mine&&groups[6].tag==='Mine, p. 3')
 assert.ok(groups[5].summary.startsWith('Superconductivity suppresses'))
 const edited=ctx.parseDraft(draft.replace('[1] [7] [12]','[1] [7] [12] [40-42]')).groups[6]
 assert.deepStrictEqual(Array.from(edited.nums),[1,7,12,40,41,42])
 assert.ok(blocks.some(b=>b.type==='ul'&&b.items.length===3))
})
let html
t('public page: figures with credit, findings, numbered annotations, map right after them, read next',()=>{
 html=ctx.makePublic(p,draft,{map:true,figures:[{src:'/assets/sho/x/fig-1.png',caption:'Fig. 2 | Gap anisotropy vs temperature',page:4},{src:'/assets/sho/x/fig-2.png',caption:'Fig. 6 | Phase diagram',page:9}]})
 assert.ok(html.startsWith('---\nlayout: review\nsho_id: '+p.id))
 const body=html.slice(html.indexOf('<div class="sho-review">'))
 const order=['<div class="sho-figs">','<h2>Key findings','<ol class="sho-groups">','<h2>Reference link map','<h2>Read next'].map(k=>body.indexOf(k))
 assert.ok(order.every(i=>i>0)&&order.every((v,i)=>!i||v>order[i-1]),order.join(','))
 assert.ok(html.includes('From Hashimoto et al., Nature Physics 2014.')&&html.includes('link: "https://doi.org/10.1038/nphys3009"')&&html.includes('paper: "Nature Physics 2014"')&&html.includes('authors: "Hashimoto et al."'))
 assert.strictEqual((html.match(/<li><span class="sho-n/g)||[]).length,7)
 assert.ok(!/\{\{|\{%/.test(html),'nothing Jekyll would treat as Liquid')
 assert.ok(!html.includes('<script'))
})
t('map: every reference placed once, hubs for all 7 groups, dashed lines for shared references',()=>{
 const svg=ctx.groupMap(ctx.parseDraft(draft).groups)
 const dots=(svg.match(/fill="#cfede7"/g)||[]).length
 const all=new Set(themes.flatMap(x=>x[1]).concat([1,7,12]))
 assert.strictEqual(dots,all.size)
 assert.ok(svg.includes('Mine \u00b7 Compare pump energies.')&&(svg.match(/stroke-dasharray="5 4"/g)||[]).length>=3)
 const xs=[...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map(m=>[+m[1],+m[2]])
 const vb=svg.match(/viewBox="0 0 (\d+) (\d+)"/).slice(1).map(Number)
 assert.ok(xs.every(([x,y])=>x>=0&&x<=vb[0]&&y>=0&&y<=vb[1]),'inside the canvas')
 const cell=+svg.match(/<rect x="[\d.]+" y="[\d.]+" width="(\d+)"/)[1]+12
 assert.ok([...svg.matchAll(/font-size="13" font-weight="600"[^>]*>([^<]*)</g)].every(m=>m[1].length*7.1<=cell-20),'labels fit their cell')
})
t('AI reply parsing keeps only real reference numbers',()=>{
 const o=ctx.parseAI('```json\n{"key_findings":["A","B"],"themes":[{"title":"T","refs":[1,2,999,"3"],"summary":"S [x]"}],"read_next":[{"ref":53,"label":"L","why":"W"},{"ref":900}]}\n```',p)
 assert.deepStrictEqual(Array.from(o.themes[0].refs),[1,2,3]); assert.strictEqual(o.themes[0].summary,'S x'); assert.strictEqual(o.readNext.length,1)
 const pr=ctx.aiPrompt(p,'[page 1] text with [1] and [7]')
 assert.ok(pr.user.includes('between 1 and 158')&&pr.user.includes('Compare pump energies')&&pr.user.includes('[53] Vishik')&&pr.system.includes('JSON'))
})
t('escaping: a hostile caption or title cannot inject HTML',()=>{
 const h=ctx.makePublic({...p,title:'X <script>'},'1. Bad <img src=x onerror=1> [1] {{site}} (AI)',{map:true,figures:[{src:'/a.png',caption:'"><script>alert(1)</script>'}]})
 assert.ok(!h.includes('<script')&&!h.includes('<img src=x')&&!/\{\{/.test(h))
})
console.log('\n'+n+' review tests passed')
