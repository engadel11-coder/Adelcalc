/* ================= Adel-Shoring Calc — App ================= */
/* Safe storage (in-memory fallback keeps the app functional anywhere) */
const mem={};const store={
 get(k){try{return localStorage.getItem(k)}catch(e){return mem[k]??null}},
 set(k,v){try{localStorage.setItem(k,v)}catch(e){mem[k]=v}},
 del(k){try{localStorage.removeItem(k)}catch(e){delete mem[k]}}};

const PROJECT_FIELDS=[
 ['companyName','Company Name'],['projectName','Project Name'],['projectNo','Project Number'],
 ['location','Project Location'],['client','Client'],['consultant','Consultant'],['contractor','Contractor'],
 ['drawingNo','Drawing Number'],['revision','Revision'],['engineer','Engineer'],['checkedBy','Checked By'],
 ['docNo','Document Number'],['date','Date'],['notes','Notes']];
const LEDGER_OPTS=[0.6,0.9,1.0,1.2,1.25,1.3,1.6,1.8,2.0,2.4];

let state={project:{date:new Date().toISOString().slice(0,10)},inputs:{},overrides:{},logo:null,tab:'proj'};
INPUT_DEFS.forEach(d=>state.inputs[d[0]]=d[3]);
try{const s=store.get('asc:auto');if(s){const p=JSON.parse(s);state={...state,...p,inputs:{...state.inputs,...p.inputs}}}}catch(e){}

let R=null; // last compute result
function num(v,dp){if(v===undefined||v===null||isNaN(v))return'—';
 const a=Math.abs(v);dp=dp??(a>=100?1:a>=1?3:4);return Number(v).toLocaleString('en-US',{maximumFractionDigits:dp,minimumFractionDigits:0})}

/* ---------- validation ---------- */
function validateInputs(){
 const errs=[];
 INPUT_DEFS.forEach(([k,label,unit,def,min,max])=>{
  const v=Number(state.inputs[k]);
  if(isNaN(v))errs.push({k,msg:`${label}: value required`});
  else if(v<min||v>max)errs.push({k,msg:`${label} = ${v} out of range [${min} – ${max}] ${unit}`});
 });
 if(!LEDGER_OPTS.includes(Number(state.inputs.gx)))errs.push({k:'gx',msg:'gx must be a Cuplock ledger size'});
 if(!LEDGER_OPTS.includes(Number(state.inputs.by)))errs.push({k:'by',msg:'by must be a Cuplock ledger size'});
 if(Number(state.inputs.jExt)>Number(state.inputs.jExtMax))errs.push({k:'jExt',msg:'Jack design extension exceeds max'});
 return errs;
}

/* ---------- live recompute ---------- */
function recalc(){
 const errs=validateInputs();
 R=errs.length?null:compute(state.inputs,state.overrides);
 store.set('asc:auto',JSON.stringify({project:state.project,inputs:state.inputs,overrides:state.overrides,logo:state.logo,tab:state.tab}));
 render(errs);
}

/* ---------- UI ---------- */
const TABS=[['proj','Project Info'],['des','Design Inputs'],['mat','Materials & Parameters'],['prop','Proposal & Overrides'],['res','Results'],['note','Calculation Note']];
function render(errs){
 document.getElementById('tabs').innerHTML=TABS.map(([id,l])=>`<button class="${state.tab===id?'active':''}" onclick="setTab('${id}')">${l}</button>`).join('');
 const ui=document.getElementById('appUI'),note=document.getElementById('noteArea');
 ui.style.display=state.tab==='note'?'none':'block';
 note.style.display=state.tab==='note'?'block':'none';
 if(state.logo)document.getElementById('hdrLogo').src=state.logo;
 if(state.tab==='note'){note.innerHTML=buildNoteHTML();return}
 let h='';
 if(errs&&errs.length)h+=`<div class="card"><h2>Input Validation</h2>${errs.map(e=>`<div class="msg error">⛔ ${e.msg}</div>`).join('')}</div>`;
 if(R&&R.warnings.length)h+=`<div class="card">${R.warnings.map(w=>`<div class="msg ${w.type==='error'?'error':'warn'}">${w.type==='error'?'⛔':'⚠️'} ${w.msg}</div>`).join('')}</div>`;
 if(state.tab==='proj')h+=projUI();
 if(state.tab==='des')h+=inputsUI('P');
 if(state.tab==='mat')h+=inputsUI('C');
 if(state.tab==='prop')h+=propUI();
 if(state.tab==='res')h+=resultsUI();
 ui.innerHTML=h;
}
function setTab(t){state.tab=t;recalc()}
function projUI(){
 return `<div class="card"><h2>Project Information</h2>
 <div class="grid">
  <div class="f"><label>Company Logo</label><input type="file" accept="image/*" onchange="loadLogo(this)">${state.logo?'<img src="'+state.logo+'" style="max-height:46px;margin-top:4px">':''}</div>
  ${PROJECT_FIELDS.map(([k,l])=>k==='notes'
    ?`<div class="f" style="grid-column:1/-1"><label>${l}</label><textarea rows="2" oninput="setProj('${k}',this.value)">${state.project[k]||''}</textarea></div>`
    :`<div class="f"><label>${l}</label><input type="${k==='date'?'date':'text'}" value="${state.project[k]||''}" oninput="setProj('${k}',this.value)"></div>`).join('')}
 </div></div>`;
}
function setProj(k,v){state.project[k]=v;store.set('asc:auto',JSON.stringify({project:state.project,inputs:state.inputs,overrides:state.overrides,logo:state.logo,tab:state.tab}))}
function loadLogo(inp){const f=inp.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{state.logo=r.result;recalc()};r.readAsDataURL(f)}
function inputsUI(group){
 const title=group==='P'?'Design Inputs (primary)':'Materials & Calculation Parameters (edit only if specifications change)';
 return `<div class="card"><h2>${title}</h2><div class="grid">`+INPUT_DEFS.filter(d=>d[6]===group).map(([k,l,u,def,min,max])=>{
  const v=state.inputs[k];const bad=isNaN(Number(v))||v<min||v>max;
  if(k==='gx'||k==='by')return `<div class="f"><label>${l}</label><select onchange="setInp('${k}',this.value)">${LEDGER_OPTS.map(o=>`<option ${Number(v)===o?'selected':''}>${o}</option>`).join('')}</select><span class="u">m — Cuplock ledger</span></div>`;
  if(k==='tubef')return `<div class="f"><label>${l}</label><select onchange="setInp('${k}',this.value)"><option value="1" ${v==1?'selected':''}>1.0 — Sound tube</option><option value="0.8" ${v==0.8?'selected':''}>0.8 — Used / rental</option></select></div>`;
  return `<div class="f"><label>${l}</label><input class="${bad?'err':''}" type="number" step="any" value="${v}" oninput="setInp('${k}',this.value)"><span class="u">${u} &nbsp; [${min} – ${max}]</span></div>`;
 }).join('')+`</div></div>`;
}
function setInp(k,v){state.inputs[k]=Number(v);recalc()}
function setOv(k,v){if(v===''||v===null)delete state.overrides[k];else state.overrides[k]=Number(v);recalc()}
function resetOv(k){delete state.overrides[k];recalc()}
function resetAllOverrides(){state.overrides={};recalc()}
function propUI(){
 if(!R)return'';
 const cfg=R.meta.config;
 const KEY=['sProp','secText:txt','gyProp','bxProp','pProp','soleProp','Pgov','gxSug'];
 const propNodes=R.nodes.filter(n=>['sPly','s75raw','s75','s100raw','s100','sAluraw','sAlu','secType','sProp','kw','gyCu','gyM','gyV','gyD','gyMax','gyProp','gxSug','bxCu','bxM','bxV','bxD','bxMax','bxProp','pPly','p75raw','p75','p100raw','p100','pAluraw','pAlu','pType','pProp','Pgov','soleProp'].includes(n.key));
 const adopted=R.nodes.filter(n=>['joist_sp','slab_gy','beam_gx','purlin_sp','sole'].includes(n.key));
 const others=R.nodes.filter(n=>!propNodes.includes(n)&&!adopted.includes(n));
 const row=n=>`<tr class="ovRow"><td>${n.label} <span class="small">(${n.key})</span>${n.overridden?' <span class="pill ovTag">OVERRIDE</span>':''}</td>
   <td class="small">${n.formula}</td><td class="num">${num(n.value)}</td><td>${n.unit}</td>
   <td><input type="number" step="any" placeholder="manual" value="${n.overridden?state.overrides[n.key]:''}" onchange="setOv('${n.key}',this.value)" class="${n.overridden?'ovr':''}"></td>
   <td><button class="rst" onclick="resetOv('${n.key}')">Reset</button></td></tr>`;
 return `<div class="card"><h2>Adopted Configuration (live)</h2>
   <div class="summary-cards">
    <div class="sc"><div class="l">Slab grid gx × gy</div><div class="v">${cfg.gx} × ${cfg.gy} m</div></div>
    <div class="sc"><div class="l">Secondary (slab)</div><div class="v" style="font-size:14px">${R.meta.secText} @ ${cfg.s*1000} mm</div></div>
    <div class="sc"><div class="l">Beam grid bx × by</div><div class="v">${cfg.bx} × ${cfg.by} m</div></div>
    <div class="sc"><div class="l">Purlin</div><div class="v" style="font-size:14px">${R.meta.pText} @ ${cfg.p*1000} mm</div></div>
    <div class="sc"><div class="l">Sole board</div><div class="v">${cfg.sole} × ${cfg.sole} mm</div></div>
    <div class="sc"><div class="l">Standard load P</div><div class="v">${num(cfg.P,2)} kN</div></div>
   </div></div>
 <div class="card"><h2>Adopted values — type a manual value to override the proposal</h2>
   <table><tr><th>Quantity</th><th>Basis</th><th>Value</th><th>Unit</th><th>Override</th><th></th></tr>${adopted.map(row).join('')}</table></div>
 <div class="card"><h2>Automatic Grid Proposal (all intermediate values overridable)</h2>
   <table><tr><th>Quantity</th><th>Formula</th><th>Value</th><th>Unit</th><th>Override</th><th></th></tr>${propNodes.map(row).join('')}</table></div>
 <div class="card"><h2>All other computed values</h2>
   <table><tr><th>Quantity</th><th>Formula</th><th>Value</th><th>Unit</th><th>Override</th><th></th></tr>${others.map(row).join('')}</table></div>`;
}
function resultsUI(){
 if(!R)return'<div class="card"><div class="msg error">Fix input validation errors to see results.</div></div>';
 const ov=Object.keys(state.overrides).length;
 const badge=R.meta.allSafe?`<span class="pill" style="background:var(--green);color:var(--greenT)">ALL SAFE — governing ${R.meta.overall.toFixed(2)}</span>`
   :`<span class="pill" style="background:var(--red);color:var(--redT)">REVIEW — governing ${R.meta.overall.toFixed(2)}</span>`;
 const rows=R.checks.map(c=>`<tr><td>${c.sheet}</td><td>${c.desc}</td><td class="small">${c.formula}</td>
   <td class="num">${num(c.value)} ${c.unit}</td><td class="num">${num(c.allow)} ${c.unit}</td>
   <td class="ratioC">${c.ratio.toFixed(2)}</td><td class="${c.status==='PASS'?'pass':'fail'}">${c.status}</td>
   <td class="small">${c.remark}</td></tr>`).join('');
 return `<div class="card"><h2>Results ${badge} ${ov?`<span class="pill ovTag">${ov} override(s) active</span>`:''}</h2>
  <div style="overflow:auto;max-height:70vh"><table>
  <tr><th>Sheet</th><th>Description</th><th>Formula</th><th>Calculated</th><th>Allowable</th><th>Ratio</th><th>PASS/FAIL</th><th>Remarks</th></tr>${rows}</table></div></div>`;
}

/* ---------- Projects (save / load) ---------- */
function projList(){try{return JSON.parse(store.get('asc:projects')||'{}')}catch(e){return{}}}
function saveProjectDlg(){
 const name=prompt('Project save name:',state.project.projectName||'Project 1');if(!name)return;
 const all=projList();all[name]={project:state.project,inputs:state.inputs,overrides:state.overrides,logo:state.logo,saved:new Date().toISOString()};
 store.set('asc:projects',JSON.stringify(all));alert('Saved ✓');toggleProjects(true);
}
function toggleProjects(force){
 const p=document.getElementById('projectsPanel');
 const show=force===true?true:p.style.display==='none';
 p.style.display=show?'block':'none';if(!show)return;
 const all=projList();const keys=Object.keys(all);
 p.innerHTML=`<h2>Saved Projects</h2>`+(keys.length?keys.map(k=>
  `<div style="display:flex;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid #eef2f7">
   <b style="flex:1">${k}</b><span class="small">${(all[k].saved||'').slice(0,16).replace('T',' ')}</span>
   <button class="btn" onclick="loadProject('${k.replace(/'/g,"\\'")}')">Load</button>
   <button class="rst" onclick="delProject('${k.replace(/'/g,"\\'")}')">Delete</button></div>`).join('')
  :'<div class="small">No saved projects yet.</div>');
}
function loadProject(k){const all=projList();if(!all[k])return;const p=all[k];
 state={...state,project:p.project||{},inputs:{...state.inputs,...p.inputs},overrides:p.overrides||{},logo:p.logo||null};recalc();toggleProjects(true)}
function delProject(k){const all=projList();delete all[k];store.set('asc:projects',JSON.stringify(all));toggleProjects(true)}

/* ---------- Calculation Note (print / PDF source) ---------- */
function esc(s){return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;')}
function buildNoteHTML(){
 if(!R)return'<div class="msg error">Fix validation errors first.</div>';
 const P=state.project,c=R.meta.config;
 const kv=PROJECT_FIELDS.filter(f=>f[0]!=='notes').map(([k,l])=>`<tr><td>${l}</td><td>${esc(P[k])||'—'}</td></tr>`).join('');
 const inpRows=INPUT_DEFS.filter(d=>d[6]==='P').map(d=>`<tr><td>${d[1]}</td><td class="num">${num(state.inputs[d[0]])}</td><td>${d[2]}</td></tr>`).join('');
 const sheets=['Slab','Beam','Wind','Jacks'];
 const secTables=sheets.map(sh=>{
  const rows=R.checks.filter(x=>x.sheet===sh).map(x=>`<tr><td>${x.desc}${x.remark?` <i class="small">(${x.remark})</i>`:''}</td><td class="small">${x.formula}</td><td class="num">${num(x.value)} ${x.unit}</td><td class="num">${num(x.allow)}</td><td style="text-align:center">${x.ratio.toFixed(2)}</td><td class="${x.status==='PASS'?'pass':'fail'}">${x.status}</td></tr>`).join('');
  return `<h3>${({Slab:'Slab Formwork Verification',Beam:'Beam Formwork Verification',Wind:'Wind, Bracing, Stability & Base Bearing',Jacks:'U-Head & Adjustable Base Jack'})[sh]}</h3>
   <table class="np"><tr><th>Check</th><th>Formula</th><th>Calculated</th><th>Allowable</th><th>Ratio</th><th>Status</th></tr>${rows}</table>`;}).join('');
 const ovList=R.nodes.filter(n=>n.overridden).map(n=>`${n.label} = ${num(n.value)} ${n.unit}`).join('; ');
 return `<div class="note">
  ${state.logo?`<img class="logoP" src="${state.logo}">`:''}
  <div class="band">DESIGN CALCULATION NOTE</div>
  <div class="band2">Cuplock Falsework — Slab &amp; Beam Vertical Support &nbsp;|&nbsp; ${esc(P.companyName)||'Adel-Shoring Calc'}</div>
  <table class="kv np">${kv}</table>
  ${P.notes?`<p><b>Notes:</b> ${esc(P.notes)}</p>`:''}
  <h3>1. Design Inputs</h3><table class="np"><tr><th>Parameter</th><th>Value</th><th>Unit</th></tr>${inpRows}</table>
  <h3>2. Adopted Configuration (auto-proposed from slab thickness &amp; beam size)</h3>
  <table class="kv np">
   <tr><td>Slab grid gx × gy</td><td>${c.gx} × ${c.gy} m &nbsp; — secondary: <b>${R.meta.secText} @ ${c.s*1000} mm</b></td></tr>
   <tr><td>Beam grid bx × by</td><td>${c.bx} × ${c.by} m &nbsp; — purlins: <b>${R.meta.pText} @ ${c.p*1000} mm</b></td></tr>
   <tr><td>Sole board / SWL_eff</td><td>${c.sole} × ${c.sole} mm &nbsp; | &nbsp; Cuplock SWL_eff = ${num(c.SWL,2)} kN</td></tr>
   <tr><td>Governing standard load</td><td>P = ${num(c.P,2)} kN &nbsp; | &nbsp; Overturning FoS = ${num(c.FoS,2)}</td></tr>
  </table>
  ${ovList?`<div class="msg warn np"><b>Manual overrides active:</b> ${ovList}</div>`:''}
  ${secTables}
  <h3>Final Summary</h3>
  <div class="concl ${R.meta.allSafe?'':'conclF'}">ENGINEERING CONCLUSION — ${R.meta.allSafe?'ACCEPTED: all checks SAFE':'REVIEW REQUIRED: one or more checks FAIL'} &nbsp; (governing utilisation ${R.meta.overall.toFixed(2)})</div>
  <p class="small">Conditions: aluminium primaries continuous over ≥3 standards; diagonal bracing every lift + plan bracing (K = 1.0); jack/U-head extension ≤ ${num(state.inputs.jExtMax)} mm; concentrated construction loads distributed by spreader boards/runways.</p>
  <h3>Signatures</h3>
  <table class="sig np"><tr><th>Prepared (Engineer)</th><th>Checked By</th><th>Approved (TWC)</th></tr>
  <tr><td>${esc(P.engineer)||''}<br>Date: ${esc(P.date)||''}</td><td>${esc(P.checkedBy)||''}<br>Date:</td><td><br>Date:</td></tr></table>
  <p class="small">Document: ${esc(P.docNo)||'—'} &nbsp; Rev ${esc(P.revision)||'—'} &nbsp; | &nbsp; Generated by Adel-Shoring Calc — calculations mirror the reference Excel workbook 1:1.</p>
 </div>`;
}
function printNote(){state.tab='note';recalc();setTimeout(()=>window.print(),150)}
function exportPdf(){printNote()} /* browser Print → Save as PDF (offline-safe, no external libs) */

/* ================= Minimal ZIP writer (store, CRC32) ================= */
const CRC_T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c}return t})();
function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=CRC_T[(c^u8[i])&0xFF]^(c>>>8);return(c^0xFFFFFFFF)>>>0}
const enc=s=>new TextEncoder().encode(s);
function buildZip(files){ // files:[{name,data:Uint8Array}]
 const parts=[],cd=[];let off=0;
 for(const f of files){
  const n=enc(f.name),d=f.data,crc=crc32(d);
  const lh=new Uint8Array(30+n.length);const dv=new DataView(lh.buffer);
  dv.setUint32(0,0x04034b50,true);dv.setUint16(4,20,true);dv.setUint16(8,0,true);
  dv.setUint32(14,crc,true);dv.setUint32(18,d.length,true);dv.setUint32(22,d.length,true);
  dv.setUint16(26,n.length,true);lh.set(n,30);
  parts.push(lh,d);
  const ce=new Uint8Array(46+n.length);const cv=new DataView(ce.buffer);
  cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);
  cv.setUint32(16,crc,true);cv.setUint32(20,d.length,true);cv.setUint32(24,d.length,true);
  cv.setUint16(28,n.length,true);cv.setUint32(42,off,true);ce.set(n,46);
  cd.push(ce);off+=lh.length+d.length;
 }
 const cdLen=cd.reduce((a,b)=>a+b.length,0);
 const eocd=new Uint8Array(22);const ev=new DataView(eocd.buffer);
 ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);
 ev.setUint32(12,cdLen,true);ev.setUint32(16,off,true);
 return new Blob([...parts,...cd,eocd]);
}
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
const xml=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

/* ================= Export: professional XLSX ================= */
function exportXlsx(){
 if(!R){alert('Fix validation errors first');return}
 const P=state.project;
 // styles: 0 default |1 title |2 header |3 kv-key |4 pass |5 fail |6 num |7 bold |8 override
 const styles=`<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
 <fonts count="5"><font><sz val="10"/><name val="Arial"/></font>
  <font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
  <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
  <font><b/><sz val="10"/><name val="Arial"/></font>
  <font><b/><sz val="10"/><color rgb="FF006100"/><name val="Arial"/></font></fonts>
 <fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFC6EFCE"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFFFC7CE"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/></patternFill></fill></fills>
 <borders count="2"><border/><border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom></border></borders>
 <cellStyleXfs count="1"><xf/></cellStyleXfs>
 <cellXfs count="9">
  <xf borderId="1" applyBorder="1"/>
  <xf fontId="1" fillId="2" applyFont="1" applyFill="1"/>
  <xf fontId="2" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>
  <xf fontId="3" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>
  <xf fontId="3" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
  <xf fontId="3" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
  <xf borderId="1" applyBorder="1" applyNumberFormat="1" numFmtId="4"/>
  <xf fontId="3" borderId="1" applyFont="1" applyBorder="1"/>
  <xf fillId="6" borderId="1" applyFill="1" applyBorder="1" applyNumberFormat="1" numFmtId="4"/></cellXfs></styleSheet>`;
 const col=i=>{let s='';i++;while(i>0){s=String.fromCharCode(65+(i-1)%26)+s;i=Math.floor((i-1)/26)}return s};
 function sheetXML(rows,widths,title){ // rows: [[{v,s,n?},...],...]
  let r='';rows.forEach((row,ri)=>{r+=`<row r="${ri+1}">`;row.forEach((c,ci)=>{if(c==null)return;
   const ref=col(ci)+(ri+1);
   if(c.n!==undefined&&c.n!==null&&!isNaN(c.n))r+=`<c r="${ref}" s="${c.s||0}"><v>${c.n}</v></c>`;
   else r+=`<c r="${ref}" t="inlineStr" s="${c.s||0}"><is><t xml:space="preserve">${xml(c.v)}</t></is></c>`;});r+='</row>'});
  const cols=widths?`<cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols>`:'';
  return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${r}</sheetData>
  <headerFooter><oddHeader>&amp;L${xml(P.companyName||'Adel-Shoring Calc')}&amp;C${xml(title)}&amp;R${xml(P.docNo||'')} Rev ${xml(P.revision||'')}</oddHeader>
  <oddFooter>&amp;L${xml(P.projectName||'')}&amp;CPage &amp;P of &amp;N&amp;R${xml(P.date||'')}</oddFooter></headerFooter></worksheet>`;
 }
 const T=(v,s)=>({v,s}),Nn=(n,s)=>({n,s:s??6});
 // Sheet 1: Project & Inputs
 const s1=[[T('ADEL-SHORING CALC — DESIGN CALCULATION',1)],[],
  [T('PROJECT INFORMATION',7)],
  ...PROJECT_FIELDS.map(([k,l])=>[T(l,3),T(P[k]||'—',0)]),
  [],[T('DESIGN INPUTS',7)],[T('Parameter',2),T('Value',2),T('Unit',2)],
  ...INPUT_DEFS.map(d=>[T(d[1],d[6]==='P'?3:0),Nn(state.inputs[d[0]]),T(d[2],0)])];
 // Sheet 2: Proposal (all nodes)
 const s2=[[T('AUTOMATIC PROPOSAL & COMPUTED VALUES',1)],[],
  [T('Quantity',2),T('Formula',2),T('Value',2),T('Unit',2),T('Override?',2)],
  ...R.nodes.map(n=>[T(n.label,0),T(n.formula,0),{n:isFinite(n.value)?n.value:'',s:n.overridden?8:6},T(n.unit,0),T(n.overridden?'MANUAL':'',0)])];
 // Sheet 3: Checks
 const s3=[[T('VERIFICATION CHECKS',1)],[],
  [T('Sheet',2),T('Description',2),T('Formula',2),T('Calculated',2),T('Allowable',2),T('Ratio',2),T('Status',2),T('Remarks',2)],
  ...R.checks.map(c=>[T(c.sheet,0),T(c.desc,0),T(c.formula,0),Nn(c.value),Nn(c.allow),Nn(c.ratio),T(c.status,c.status==='PASS'?4:5),T(c.remark,0)])];
 // Sheet 4: Summary
 const cfg=R.meta.config;
 const s4=[[T('SUMMARY — ADOPTED CONFIGURATION',1)],[],
  [T('Slab grid gx × gy',3),T(`${cfg.gx} × ${cfg.gy} m`,0)],
  [T('Secondary (slab)',3),T(`${R.meta.secText} @ ${cfg.s*1000} mm`,0)],
  [T('Beam grid bx × by',3),T(`${cfg.bx} × ${cfg.by} m`,0)],
  [T('Purlins',3),T(`${R.meta.pText} @ ${cfg.p*1000} mm`,0)],
  [T('Sole board',3),T(`${cfg.sole} × ${cfg.sole} mm`,0)],
  [T('Standard load P',3),Nn(cfg.P)],[T('Overturning FoS',3),Nn(cfg.FoS)],
  [T('GOVERNING UTILISATION',3),Nn(R.meta.overall)],
  [T('RESULT',3),T(R.meta.allSafe?'ALL SAFE':'REVIEW',R.meta.allSafe?4:5)]];
 const sheets=[['Project & Inputs',s1,[34,16,10]],['Proposal',s2,[36,40,13,9,10]],['Checks',s3,[8,40,34,13,13,8,9,26]],['Summary',s4,[28,34]]];
 const files=[
  {name:'[Content_Types].xml',data:enc(`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`)},
  {name:'_rels/.rels',data:enc(`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`)},
  {name:'xl/workbook.xml',data:enc(`<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${xml(s[0])}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`)},
  {name:'xl/_rels/workbook.xml.rels',data:enc(`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`)},
  {name:'xl/styles.xml',data:enc(`<?xml version="1.0"?>`+styles)},
  ...sheets.map((s,i)=>({name:`xl/worksheets/sheet${i+1}.xml`,data:enc(`<?xml version="1.0"?>`+sheetXML(s[1],s[2],s[0]))})),
 ];
 download(buildZip(files),`AdelShoringCalc_${(P.projectNo||'calc')}.xlsx`);
}

/* ================= Export: professional DOCX ================= */
function exportDocx(){
 if(!R){alert('Fix validation errors first');return}
 const P=state.project,cfg=R.meta.config;
 const run=(t,o={})=>`<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="${o.sz||20}"/>${o.b?'<w:b/>':''}${o.col?`<w:color w:val="${o.col}"/>`:''}${o.i?'<w:i/>':''}</w:rPr><w:t xml:space="preserve">${xml(t)}</w:t></w:r>`;
 const par=(t,o={})=>`<w:p><w:pPr>${o.shd?`<w:shd w:val="clear" w:fill="${o.shd}"/>`:''}<w:spacing w:after="${o.after??80}"/></w:pPr>${run(t,o)}</w:p>`;
 const cell=(t,o={})=>`<w:tc><w:tcPr><w:tcW w:w="${o.w||2000}" w:type="dxa"/>${o.shd?`<w:shd w:val="clear" w:fill="${o.shd}"/>`:''}<w:tcBorders><w:top w:val="single" w:color="BFBFBF" w:sz="4"/><w:bottom w:val="single" w:color="BFBFBF" w:sz="4"/><w:left w:val="single" w:color="BFBFBF" w:sz="4"/><w:right w:val="single" w:color="BFBFBF" w:sz="4"/></w:tcBorders></w:tcPr><w:p><w:pPr><w:spacing w:after="0"/></w:pPr>${run(t,{sz:o.sz||17,b:o.b,col:o.col})}</w:p></w:tc>`;
 const tbl=rows=>`<w:tbl><w:tblPr><w:tblW w:w="9800" w:type="dxa"/></w:tblPr>${rows.map(r=>`<w:tr>${r}</w:tr>`).join('')}</w:tbl><w:p><w:pPr><w:spacing w:after="60"/></w:pPr></w:p>`;
 const hdrRow=(labels,ws)=>labels.map((l,i)=>cell(l,{w:ws[i],b:1,col:'FFFFFF',shd:'1F4E78'})).join('');
 let logoRel='',logoXML='',media=[];
 if(state.logo&&state.logo.startsWith('data:image')){
  const b64=state.logo.split(',')[1];const bin=atob(b64);const u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
  const ext=state.logo.includes('png')?'png':'jpeg';
  media.push({name:`word/media/logo.${ext}`,data:u8,ext});
  logoRel=`<Relationship Id="rIdL" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.${ext}"/>`;
  logoXML=`<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="1400000" cy="700000"/><wp:docPr id="1" name="logo"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="logo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rIdL"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1400000" cy="700000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
 }
 const kvRows=PROJECT_FIELDS.filter(f=>f[0]!=='notes').map(([k,l])=>cell(l,{w:2600,b:1,shd:'DDEBF7'})+cell(P[k]||'—',{w:7200})).map(r=>r);
 const checkTbl=sh=>{const rows=R.checks.filter(x=>x.sheet===sh);
  return tbl([hdrRow(['Check','Formula','Calculated','Allowable','Ratio','Status'],[2900,2500,1500,1300,700,900]),
   ...rows.map(x=>cell(x.desc,{w:2900})+cell(x.formula,{w:2500,sz:15})+cell(num(x.value)+' '+x.unit,{w:1500})+cell(num(x.allow),{w:1300})+cell(x.ratio.toFixed(2),{w:700})+cell(x.status,{w:900,b:1,col:x.status==='PASS'?'006100':'9C0006',shd:x.status==='PASS'?'E2EFDA':'FCE4E4'}))]);}
 const body=logoXML
  +par('DESIGN CALCULATION NOTE',{sz:34,b:1,col:'FFFFFF',shd:'1F4E78'})
  +par(`Cuplock Falsework — Slab & Beam Vertical Support  |  ${P.companyName||'Adel-Shoring Calc'}`,{sz:23,b:1,col:'FFFFFF',shd:'2E75B6'})
  +tbl(kvRows)
  +(P.notes?par('Notes: '+P.notes,{i:1,sz:18}):'')
  +par('1. Design Inputs',{sz:24,b:1,col:'1F4E78',after:60})
  +tbl([hdrRow(['Parameter','Value','Unit'],[5200,2600,2000]),...INPUT_DEFS.filter(d=>d[6]==='P').map(d=>cell(d[1],{w:5200,b:1,shd:'DDEBF7'})+cell(num(state.inputs[d[0]]),{w:2600})+cell(d[2],{w:2000}))])
  +par('2. Adopted Configuration',{sz:24,b:1,col:'1F4E78',after:60})
  +tbl([cell('Slab grid gx × gy',{w:2600,b:1,shd:'DDEBF7'})+cell(`${cfg.gx} × ${cfg.gy} m — secondary: ${R.meta.secText} @ ${cfg.s*1000} mm`,{w:7200}),
        cell('Beam grid bx × by',{w:2600,b:1,shd:'DDEBF7'})+cell(`${cfg.bx} × ${cfg.by} m — purlins: ${R.meta.pText} @ ${cfg.p*1000} mm`,{w:7200}),
        cell('Sole board / SWL_eff',{w:2600,b:1,shd:'DDEBF7'})+cell(`${cfg.sole} × ${cfg.sole} mm  |  SWL_eff = ${num(cfg.SWL,2)} kN`,{w:7200}),
        cell('Standard load / FoS',{w:2600,b:1,shd:'DDEBF7'})+cell(`P = ${num(cfg.P,2)} kN  |  Overturning FoS = ${num(cfg.FoS,2)}`,{w:7200})])
  +par('3. Slab Formwork Verification',{sz:24,b:1,col:'1F4E78',after:60})+checkTbl('Slab')
  +par('4. Beam Formwork Verification',{sz:24,b:1,col:'1F4E78',after:60})+checkTbl('Beam')
  +par('5. Wind, Bracing, Stability & Base Bearing',{sz:24,b:1,col:'1F4E78',after:60})+checkTbl('Wind')
  +par('6. U-Head & Adjustable Base Jack',{sz:24,b:1,col:'1F4E78',after:60})+checkTbl('Jacks')
  +par(`ENGINEERING CONCLUSION — ${R.meta.allSafe?'ACCEPTED: ALL CHECKS SAFE':'REVIEW REQUIRED'}  (governing utilisation ${R.meta.overall.toFixed(2)})`,{sz:22,b:1,col:R.meta.allSafe?'006100':'9C0006',shd:R.meta.allSafe?'E2EFDA':'FCE4E4'})
  +par('Signatures',{sz:24,b:1,col:'1F4E78',after:60})
  +tbl([hdrRow(['Prepared (Engineer)','Checked By','Approved (TWC)'],[3266,3266,3266]),
        cell((P.engineer||'')+'   Date: '+(P.date||''),{w:3266})+cell(P.checkedBy||'',{w:3266})+cell('',{w:3266})])
  +par(`Document ${P.docNo||'—'} Rev ${P.revision||'—'} — generated by Adel-Shoring Calc; calculations mirror the reference Excel workbook 1:1.`,{sz:15,i:1,col:'808080'});
 const doc=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000"/></w:sectPr></w:body></w:document>`;
 const files=[
  {name:'[Content_Types].xml',data:enc(`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`)},
  {name:'_rels/.rels',data:enc(`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`)},
  {name:'word/_rels/document.xml.rels',data:enc(`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${logoRel}</Relationships>`)},
  {name:'word/document.xml',data:enc(doc)},
  ...media.map(m=>({name:m.name,data:m.data})),
 ];
 download(buildZip(files),`AdelShoringCalc_${(P.projectNo||'calc')}.docx`);
}

/* ---------- PWA ---------- */
try{if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});}catch(e){}
recalc();
