/* ============ Adel-Shoring Calc — Calculation Engine ============
   Ported 1:1 from Cuplock_AutoGrid_Designer-2.xlsx (Single Source of Truth)
   Every node key mirrors the workbook name. NO simplifications.        */
const LEDGERS=[2.4,2.0,1.8,1.6,1.3,1.25,1.2,1.0,0.9,0.6];
const S_SET=[0.3,0.25,0.2,0.15,0.1];      // joist spacing catalogue
const P_SET=[0.2,0.15,0.1];               // purlin spacing catalogue
function roundDown(x,set,fallback){for(const v of set){if(x>=v)return v}return fallback===undefined?0:fallback}

const INPUT_DEFS=[ // [key,label,unit,default,min,max,group]  group: P=primary C=constant
 ['t','Slab thickness','m',0.30,0.15,2.0,'P'],
 ['beam_d','Beam depth','m',1.0,0.2,3.0,'P'],
 ['beam_w','Beam soffit width','m',0.5,0.2,2.0,'P'],
 ['H','Total support height','m',6.0,2.0,10.0,'P'],
 ['lift','Lift height (braced)','m',1.5,0.5,1.5,'P'],
 ['Vw','Basic wind speed','m/s',45,20,60,'P'],
 ['soil','Soil allowable bearing','kN/m2',150,50,500,'P'],
 ['tubef','Tube condition (1.0 sound / 0.8 used)','-',1.0,0.8,1.0,'P'],
 ['target','Target utilisation for proposal','-',0.95,0.5,1.0,'P'],
 ['gx','Ledger X — joist span / alu spacing','m',1.2,0.6,2.4,'P'],
 ['by','Beam ledger Y (alu span)','m',1.2,0.6,2.4,'P'],
 ['gc','Concrete density','kN/m3',25,20,30,'C'],
 ['fw','Formwork self-weight','kN/m2',0.5,0.1,2,'C'],
 ['LL','Live load (ACI 347 min)','kN/m2',2.4,1.5,10,'C'],
 ['imp','Impact / factored multiplier','-',1.1,1.0,1.5,'C'],
 ['Zp','Plywood Z eff','mm3',23120,1000,1e6,'C'],
 ['Ip','Plywood I eff','mm4',245800,1e4,1e7,'C'],
 ['IbQ','Plywood Ib/Q','mm2',14830,1e3,1e6,'C'],
 ['Fbp','Plywood Fb','N/mm2',16.6,5,40,'C'],
 ['Fsp','Plywood Fs','N/mm2',0.62,0.2,3,'C'],
 ['Ep','Plywood E','N/mm2',11376,5e3,2e4,'C'],
 ['wb_','Whitewood b (size 1)','mm',75,50,150,'C'],
 ['wd_','Whitewood d (size 1)','mm',75,50,150,'C'],
 ['Fbw0','Whitewood Fb base','N/mm2',7.0,3,15,'C'],
 ['K8','Load-sharing K8','-',1.1,1.0,1.2,'C'],
 ['Fvw0','Whitewood Fv base','N/mm2',0.60,0.3,2,'C'],
 ['Ew','Whitewood E','N/mm2',8800,5e3,15e3,'C'],
 ['Ma','Aluminium M allow','kN.m',7.7,2,30,'C'],
 ['Va','Aluminium V allow','kN',40,10,150,'C'],
 ['Ia','Aluminium I','mm4',3806638,1e5,5e7,'C'],
 ['Ea','Aluminium E','N/mm2',70000,6e4,8e4,'C'],
 ['SWL0','Cuplock SWL (sound tube)','kN',42.94,10,100,'C'],
 ['Ast','Standard area','mm2',453,300,1000,'C'],
 ['rst','Radius of gyration','mm',16,10,30,'C'],
 ['Fy','Tube yield','N/mm2',240,200,400,'C'],
 ['Esteel','Steel E','N/mm2',200000,190000,210000,'C'],
 ['selfwt','Standard self-weight','kN',0.5,0.1,2,'C'],
 ['Stube','Tube section modulus','mm3',4800,2000,10000,'C'],
 ['coupler','Coupler SWL','kN',6.3,3,15,'C'],
 ['defl_n','Deflection limit L/n','-',360,180,500,'C'],
 ['Kz','Wind Kz','-',0.85,0.5,1.2,'C'],
 ['Kzt','Wind Kzt','-',1.0,1.0,1.5,'C'],
 ['Kd','Wind Kd','-',0.85,0.5,1.0,'C'],
 ['Gf','Gust factor','-',0.85,0.8,1.0,'C'],
 ['Cf','Force coefficient','-',1.3,1.0,2.0,'C'],
 ['phi','Solidity ratio','-',0.15,0.05,1.0,'C'],
 ['bp','Base plate side','mm',150,100,300,'C'],
 ['rc','RC slab allowable bearing','kN/m2',8750,2000,20000,'C'],
 ['jdia','Jack solid spindle dia','mm',36,30,50,'C'],
 ['jExt','Jack design extension','mm',300,50,600,'C'],
 ['jExtMax','Jack max extension','mm',600,300,900,'C'],
 ['jK','Jack K factor','-',2.0,1.0,2.5,'C'],
 ['jSWL','Jack SWL @ ext<=300','kN',42.94,10,100,'C'],
 ['jFoS','Jack buckling FoS','-',2.0,1.5,3.0,'C'],
 ['timPerp','Timber compression perp','N/mm2',2.1,1.0,5.0,'C'],
];

/* compute(inputs, overrides) -> {nodes, checks, warnings, meta}
   Every computed node passes through N() so a user override replaces it
   and propagates to all dependents (identical to editing the Excel cell). */
function compute(inp,ov){
  ov=ov||{};
  const nodes=[],checks=[],warnings=[];
  const V={};
  function N(key,label,unit,formula,fn){
    const overridden=Object.prototype.hasOwnProperty.call(ov,key)&&ov[key]!==''&&ov[key]!==null&&!isNaN(ov[key]);
    const val=overridden?Number(ov[key]):fn();
    V[key]=val;
    nodes.push({key,label,unit,formula,value:val,overridden});
    return val;
  }
  function CH(sheet,desc,formula,value,unit,allow,remark,mode){ // mode 'le' (default) ratio<=1 ; 'fos' value>=allow
    const ratio=mode==='fos'?(allow/value>0?value/allow:NaN):value/allow;
    const pass=mode==='fos'?value>=allow:ratio<=1.0;
    checks.push({sheet,desc,formula,value,unit,allow,ratio:mode==='fos'?value/allow:ratio,status:pass?'PASS':'FAIL',remark:remark||'',mode});
    return pass;
  }
  const I=k=>Number(inp[k]);

  /* ---- DERIVED (Inputs sheet) ---- */
  const Zw=N('Zw','Whitewood Z = b·d²/6','mm3','b·d²/6',()=>I('wb_')*I('wd_')**2/6);
  const Iw=N('Iw','Whitewood I = b·d³/12','mm4','b·d³/12',()=>I('wb_')*I('wd_')**3/12);
  const Fbw=N('Fbw','Whitewood Fb ×K8','N/mm2','Fb0·K8',()=>I('Fbw0')*I('K8'));
  const Fvw=N('Fvw','Whitewood Fv ×K8','N/mm2','Fv0·K8',()=>I('Fvw0')*I('K8'));
  const Z100=N('Z100','Whitewood 100×100 Z','mm3','100·100²/6',()=>100*100**2/6);
  const I100=N('I100','Whitewood 100×100 I','mm4','100·100³/12',()=>100*100**3/12);
  const SWL=N('SWL','Cuplock SWL effective','kN','SWL0·tube factor',()=>I('SWL0')*I('tubef'));
  const ws_sl=N('ws_sl','Slab service ws','kN/m2','t·γc+LL+fw',()=>I('t')*I('gc')+I('LL')+I('fw'));
  const wu_sl=N('wu_sl','Slab factored wu','kN/m2','ws·imp',()=>V.ws_sl*I('imp'));
  const ws_bm=N('ws_bm','Beam service ws','kN/m2','d·γc+LL+fw',()=>I('beam_d')*I('gc')+I('LL')+I('fw'));
  const wu_bm=N('wu_bm','Beam factored wu','kN/m2','ws·imp',()=>V.ws_bm*I('imp'));
  const gx=I('gx'),by=I('by'),T=I('target'),n=I('defl_n');

  /* ---- PROPOSAL: secondary member cascade ---- */
  N('sPly','s max — plywood','m','min(shear,bend,defl)',()=>Math.min(
    I('Fsp')*I('IbQ')/(600*V.wu_sl),
    Math.sqrt(I('Fbp')*I('Zp')*10/(1e6*V.wu_sl)),
    Math.cbrt(145*I('Ep')*I('Ip')/(360*V.ws_sl))/1000));
  N('s75raw','s max — whitewood 75×75','m','min(ply,shear,bend,defl)·target',()=>Math.min(
    V.sPly, V.Fvw*I('wb_')*I('wd_')/(900*V.wu_sl*gx),
    V.Fbw*V.Zw*10/(1e6*V.wu_sl*gx**2),
    145*I('Ew')*V.Iw/(360*V.ws_sl*(gx*1000)**3))*T);
  N('s75','75×75 rounded (0=infeasible)','m','round-down',()=>roundDown(V.s75raw,S_SET,0));
  N('s100raw','s max — whitewood 100×100','m','min(...)·target',()=>Math.min(
    V.sPly, V.Fvw*100*100/(900*V.wu_sl*gx),
    V.Fbw*V.Z100*10/(1e6*V.wu_sl*gx**2),
    145*I('Ew')*V.I100/(360*V.ws_sl*(gx*1000)**3))*T);
  N('s100','100×100 rounded','m','round-down',()=>roundDown(V.s100raw,S_SET,0));
  N('sAluraw','s max — aluminium secondary','m','min(...)·target',()=>Math.min(
    V.sPly, 10*I('Ma')/(V.wu_sl*gx**2), I('Va')/(0.6*V.wu_sl*gx),
    145*I('Ea')*I('Ia')/(360*V.ws_sl*(gx*1000)**3))*T);
  N('sAlu','aluminium rounded','m','round-down',()=>roundDown(V.sAluraw,S_SET,0));
  const secType=N('secType','Selected secondary (1/2/3)','-','cascade 75→100→alu',()=>V.s75>0?1:(V.s100>0?2:3));
  const secText=['','Whitewood 75x75','Whitewood 100x100','Aluminium beam'][secType];
  N('sProp','PROPOSED joist spacing','m','per selected member',()=>[0,V.s75,V.s100,V.sAlu][V.secType]);
  N('bsec','selected b=d','mm','choose',()=>[0,75,100,0][V.secType]);
  N('Zsec','selected Z','mm3','choose',()=>[0,V.Zw,V.Z100,0][V.secType]);
  N('Isec','selected I','mm4','choose',()=>[0,V.Iw,V.I100,I('Ia')][V.secType]);
  N('Esec','selected E','N/mm2','choose',()=>[0,I('Ew'),I('Ew'),I('Ea')][V.secType]);

  const pw_expr=0.613*I('Kz')*I('Kzt')*I('Kd')*I('Vw')**2/1000*I('Gf')*I('Cf')*I('phi');
  N('kw','Wind interaction term (8/9)Mw/Ma','-','AISC H1-1 reserve',()=>(8/9)*(pw_expr*gx*I('lift')**2/8)/(0.66*I('Fy')*I('Stube')/1e6));
  N('gyCu','gy max — standard axial+wind','m','(SWL(1−kw)−sw)/(wu·gx)',()=>(V.SWL*(1-V.kw)-I('selfwt'))/(V.wu_sl*gx));
  N('gyM','gy max — alu bending','m','√(10Ma/(wu·gx))',()=>Math.sqrt(I('Ma')*10/(V.wu_sl*gx)));
  N('gyV','gy max — alu shear','m','Va/(0.6wu·gx)',()=>I('Va')/(0.6*V.wu_sl*gx));
  N('gyD','gy max — alu deflection','m','∛(145EI/(360ws·gx))',()=>Math.cbrt(145*I('Ea')*I('Ia')/(360*V.ws_sl*gx))/1000);
  N('gyMax','gy limit','m','min(gyCu, target·min(M,V,D))',()=>Math.min(V.gyCu,Math.min(V.gyM,V.gyV,V.gyD)*T));
  N('gyProp','PROPOSED slab grid Y','m','Cuplock ledger round-down',()=>roundDown(V.gyMax,LEDGERS,0.6));
  const gyWarn=V.gyMax<0.6;
  N('gxSug','Suggested gx (if warning)','m','largest ledger giving gy=0.6',()=>roundDown((V.SWL*(1-V.kw)-I('selfwt'))/(V.wu_sl*0.6),LEDGERS,0.6));
  if(gyWarn)warnings.push({type:'error',msg:`Grid infeasible: required gy < 0.6 m at gx=${gx}. Reduce gx — suggested gx = ${V.gxSug} m.`});

  N('bxCu','bx max — standard axial+wind','m','(SWL(1−kw)−sw)/(wu·by)',()=>(V.SWL*(1-V.kw)-I('selfwt'))/(V.wu_bm*by));
  N('bxM','bx max — alu bending','m','10Ma/(wu·by²)',()=>I('Ma')*10/(V.wu_bm*by**2));
  N('bxV','bx max — alu shear','m','Va/(0.6wu·by)',()=>I('Va')/(0.6*V.wu_bm*by));
  N('bxD','bx max — alu deflection','m','(by/n)·145EI/(ws·by⁴)',()=>(by*1000/n)*145*I('Ea')*I('Ia')/(V.ws_bm*(by*1000)**4));
  N('bxMax','bx limit','m','min(bxCu, target·min(M,V,D))',()=>Math.min(V.bxCu,Math.min(V.bxM,V.bxV,V.bxD)*T));
  N('bxProp','PROPOSED beam grid X','m','ledger round-down',()=>roundDown(V.bxMax,LEDGERS,0.6));

  N('pPly','p max — plywood','m','min(shear,bend,defl)',()=>Math.min(
    I('Fsp')*I('IbQ')/(600*V.wu_bm),
    Math.sqrt(I('Fbp')*I('Zp')*10/(1e6*V.wu_bm)),
    Math.cbrt(145*I('Ep')*I('Ip')/(360*V.ws_bm))/1000));
  N('p75raw','p max — whitewood 75×75','m','min(...)·target',()=>Math.min(
    V.pPly, V.Fvw*I('wb_')*I('wd_')/(900*V.wu_bm*V.bxProp),
    V.Fbw*V.Zw*10/(1e6*V.wu_bm*V.bxProp**2),
    145*I('Ew')*V.Iw/(360*V.ws_bm*(V.bxProp*1000)**3))*T);
  N('p75','75×75 rounded','m','round-down',()=>roundDown(V.p75raw,P_SET,0));
  N('p100raw','p max — whitewood 100×100','m','min(...)·target',()=>Math.min(
    V.pPly, V.Fvw*100*100/(900*V.wu_bm*V.bxProp),
    V.Fbw*V.Z100*10/(1e6*V.wu_bm*V.bxProp**2),
    145*I('Ew')*V.I100/(360*V.ws_bm*(V.bxProp*1000)**3))*T);
  N('p100','100×100 rounded','m','round-down',()=>roundDown(V.p100raw,P_SET,0));
  N('pAluraw','p max — aluminium secondary','m','min(...)·target',()=>Math.min(
    V.pPly, 10*I('Ma')/(V.wu_bm*V.bxProp**2), I('Va')/(0.6*V.wu_bm*V.bxProp),
    145*I('Ea')*I('Ia')/(360*V.ws_bm*(V.bxProp*1000)**3))*T);
  N('pAlu','aluminium rounded','m','round-down',()=>roundDown(V.pAluraw,P_SET,0));
  const pType=N('pType','Selected purlin member (1/2/3)','-','cascade',()=>V.p75>0?1:(V.p100>0?2:3));
  const pText=['','Whitewood 75x75','Whitewood 100x100','Aluminium beam'][pType];
  N('pProp','PROPOSED purlin spacing','m','per selected member',()=>[0,V.p75,V.p100,V.pAlu][V.pType]);
  N('bpec','purlin selected b=d','mm','choose',()=>[0,75,100,0][V.pType]);
  N('Zpec','purlin selected Z','mm3','choose',()=>[0,V.Zw,V.Z100,0][V.pType]);
  N('Ipec','purlin selected I','mm4','choose',()=>[0,V.Iw,V.I100,I('Ia')][V.pType]);
  N('Epec','purlin selected E','N/mm2','choose',()=>[0,I('Ew'),I('Ew'),I('Ea')][V.pType]);

  /* ---- ADOPTED (override = the Excel blue override cells) ---- */
  const s=N('joist_sp','ADOPTED joist spacing','m','override or proposal',()=>V.sProp);
  const gy=N('slab_gy','ADOPTED slab grid Y','m','override or proposal',()=>V.gyProp);
  const bx=N('beam_gx','ADOPTED beam grid X','m','override or proposal',()=>V.bxProp);
  const p=N('purlin_sp','ADOPTED purlin spacing','m','override or proposal',()=>V.pProp);
  N('Pgov','Governing standard load P','kN','wu·gx·gy+sw',()=>V.wu_sl*gx*V.slab_gy+I('selfwt'));
  N('soleProp','PROPOSED sole board side','mm','max(400,⌈√(P/q)⌉₅₀)',()=>Math.max(400,Math.ceil(Math.sqrt(V.Pgov/I('soil'))*1000/50)*50));
  const sole=N('sole','ADOPTED sole board side','mm','override or proposal',()=>V.soleProp);

  /* ================= SLAB CHECKS ================= */
  const Mply=N('Mply','Plywood M','kN.m/m','wu·s²/10',()=>V.wu_sl*V.joist_sp**2/10);
  CH('Slab','Plywood — bending fb','fb = M·10⁶/Zp',Mply*1e6/I('Zp'),'N/mm2',I('Fbp'),'span = joist spacing');
  CH('Slab','Plywood — shear fs','fs = 0.6wu·s·10³/(Ib/Q)',0.6*V.wu_sl*V.joist_sp*1000/I('IbQ'),'N/mm2',I('Fsp'));
  CH('Slab','Plywood — deflection','δ = ws·s⁴/(145EI)',V.ws_sl*(V.joist_sp*1000)**4/(145*I('Ep')*I('Ip')),'mm',V.joist_sp*1000/n,'limit L/'+n);
  const wl=N('wl','Joist line load wu','kN/m','wu·s',()=>V.wu_sl*V.joist_sp);
  const wls=N('wls','Joist line load ws','kN/m','ws·s',()=>V.ws_sl*V.joist_sp);
  const Mj=N('Mj','Joist M','kN.m','wl·gx²/10',()=>V.wl*gx**2/10);
  const Vj=N('Vj','Joist V','kN','0.6·wl·gx',()=>0.6*V.wl*gx);
  const t3=V.secType===3;
  CH('Slab',`Secondary (${secText}) — bending`,t3?'M ≤ Ma':'fb = M·10⁶/Z',t3?Mj:Mj*1e6/V.Zsec,t3?'kN.m':'N/mm2',t3?I('Ma'):V.Fbw,'member auto-selected');
  CH('Slab',`Secondary (${secText}) — shear`,t3?'V ≤ Va':'τ = 1.5V·10³/(b·d)',t3?Vj:1.5*Vj*1000/(V.bsec*V.bsec),t3?'kN':'N/mm2',t3?I('Va'):V.Fvw);
  CH('Slab','Secondary — deflection','δ = wls·gx⁴/(145EI)',V.wls*(gx*1000)**4/(145*V.Esec*V.Isec),'mm',gx*1000/n);
  const al=N('al','Alu line load wu','kN/m','wu·gx',()=>V.wu_sl*gx);
  const als=N('als','Alu line load ws','kN/m','ws·gx',()=>V.ws_sl*gx);
  CH('Slab','Aluminium primary — bending M','M = al·gy²/10',al*V.slab_gy**2/10,'kN.m',I('Ma'),'continuous ≥3 spans');
  CH('Slab','Aluminium primary — shear V','V = 0.6·al·gy',0.6*al*V.slab_gy,'kN',I('Va'));
  CH('Slab','Aluminium primary — deflection','δ = als·gy⁴/(145EI)',als*(V.slab_gy*1000)**4/(145*I('Ea')*I('Ia')),'mm',V.slab_gy*1000/n);
  const trib=N('trib','Tributary area','m2','gx·gy',()=>gx*V.slab_gy);
  const Psl=N('Psl','Standard axial P (slab)','kN','wu·A+sw',()=>V.wu_sl*V.trib+I('selfwt'));
  CH('Slab','Cuplock standard (slab) — axial','P = wu·A+sw ≤ SWL_eff',Psl,'kN',SWL,`SWL_eff incl. tube factor ${I('tubef')}`);
  const lam=N('lam','Slenderness λ','-','K·L/r',()=>I('lift')*1000/I('rst'));
  N('scr','Euler σcr','N/mm2','π²E/λ²',()=>Math.PI**2*I('Esteel')/V.lam**2);
  N('Pcr','Euler Pcr','kN','σcr·A',()=>V.scr*I('Ast')/1000);
  const Mw=N('Mw','Wind moment on lift Mw','kN.m','pw·gx·lift²/8',()=>pw_expr*gx*I('lift')**2/8);
  const Mat=N('Mat','Tube Ma','kN.m','0.66Fy·S',()=>0.66*I('Fy')*I('Stube')/1e6);
  CH('Slab','Combined axial + wind (AISC H1-1)','P/SWL+(8/9)Mw/Ma ≤ 1',Psl/SWL+(8/9)*Mw/Mat,'-',1.0);

  /* ================= BEAM CHECKS ================= */
  const bwl=N('bwl','Purlin line load wu','kN/m','wu·p',()=>V.wu_bm*V.purlin_sp);
  const bwls=N('bwls','Purlin line load ws','kN/m','ws·p',()=>V.ws_bm*V.purlin_sp);
  const bMj=N('bMj','Purlin M','kN.m','bwl·bx²/10',()=>V.bwl*V.beam_gx**2/10);
  const bVj=N('bVj','Purlin V','kN','0.6·bwl·bx',()=>0.6*V.bwl*V.beam_gx);
  const pt3=V.pType===3;
  CH('Beam',`Purlin (${pText}) — bending`,pt3?'M ≤ Ma':'fb = M·10⁶/Z',pt3?bMj:bMj*1e6/V.Zpec,pt3?'kN.m':'N/mm2',pt3?I('Ma'):V.Fbw);
  CH('Beam',`Purlin (${pText}) — shear`,pt3?'V ≤ Va':'τ = 1.5V·10³/(b·d)',pt3?bVj:1.5*bVj*1000/(V.bpec*V.bpec),pt3?'kN':'N/mm2',pt3?I('Va'):V.Fvw);
  CH('Beam','Purlin — deflection','δ = bwls·bx⁴/(145EI)',V.bwls*(V.beam_gx*1000)**4/(145*V.Epec*V.Ipec),'mm',V.beam_gx*1000/n);
  const bal=N('bal','Beam alu line load wu','kN/m','wu·bx',()=>V.wu_bm*V.beam_gx);
  const bals=N('bals','Beam alu line load ws','kN/m','ws·bx',()=>V.ws_bm*V.beam_gx);
  CH('Beam','Aluminium primary — bending M','M = bal·by²/10',bal*by**2/10,'kN.m',I('Ma'));
  CH('Beam','Aluminium primary — shear V','V = 0.6·bal·by',0.6*bal*by,'kN',I('Va'));
  CH('Beam','Aluminium primary — deflection','δ = bals·by⁴/(145EI)',bals*(by*1000)**4/(145*I('Ea')*I('Ia')),'mm',by*1000/n);
  const Pbm=N('Pbm','Standard axial P (beam)','kN','wu·bx·by+sw',()=>V.wu_bm*V.beam_gx*by+I('selfwt'));
  CH('Beam','Cuplock standard (beam) — axial','P ≤ SWL_eff',Pbm,'kN',SWL);

  /* ================= WIND / STABILITY / BASE ================= */
  const qz=N('qz','qz','kN/m2','0.613KzKztKd·V²',()=>0.613*I('Kz')*I('Kzt')*I('Kd')*I('Vw')**2/1000);
  const pw=N('pw','p_wind','kN/m2','qz·Gf·Cf·φ',()=>V.qz*I('Gf')*I('Cf')*I('phi'));
  const Fwl=N('Fwl','Fw per std per lift','kN','pw·gx·lift',()=>V.pw*gx*I('lift'));
  const Fwh=N('Fwh','Fw per line full height','kN','pw·gx·H',()=>V.pw*gx*I('H'));
  const l25=N('l25','2.5% lateral','kN','0.025·P',()=>0.025*V.Psl);
  const gov=N('gov','Governing lateral','kN','max(2.5%,wind)',()=>Math.max(V.l25,V.Fwl));
  CH('Wind','Bracing coupler @45°','F/cos45 ≤ coupler SWL',gov/Math.cos(Math.PI/4),'kN',I('coupler'));
  const Mot=N('Mot','Overturning M','kN.m','Fwh·H/2',()=>V.Fwh*I('H')/2);
  const Mr=N('Mr','Restoring M','kN.m','P·gx/2',()=>V.Psl*gx/2);
  CH('Wind','Stability — overturning FoS','FoS = Mr/Mot ≥ 1.5',Mr/Mot,'-',1.5,'','fos');
  CH('Wind','Base bearing on RC slab','P/A_plate',Psl/((I('bp')/1000)**2),'kN/m2',I('rc'));
  CH('Wind','Base bearing on soil (sole)','P/A_sole',Psl/((V.sole/1000)**2),'kN/m2',I('soil'),`sole ${V.sole}×${V.sole} mm`);

  /* ================= JACKS ================= */
  CH('Jacks','U-head — axial vs SWL','P ≤ jack SWL',Psl,'kN',I('jSWL'),'SWL valid ext ≤300 mm');
  CH('Jacks','Base jack — axial vs SWL','P ≤ jack SWL',Psl,'kN',I('jSWL'));
  const jI=N('jI','Spindle I','mm4','π/64·d⁴',()=>Math.PI/64*I('jdia')**4);
  const jPcr=N('jPcr','Spindle Euler Pcr','kN','π²EI/(K·A)²',()=>Math.PI**2*I('Esteel')*V.jI/(I('jK')*I('jExtMax'))**2/1000);
  const jPall=N('jPall','Spindle allowable','kN','Pcr/FoS',()=>V.jPcr/I('jFoS'));
  CH('Jacks','Base jack — spindle buckling','P ≤ Pcr/FoS @max ext',Psl,'kN',jPall);
  CH('Jacks','Base plate bearing on sole board','σ = P/A_plate ≤ f_c⊥',Psl*1000/(I('bp')*I('bp')),'N/mm2',I('timPerp'));
  CH('Jacks','Jack extension (design vs max)','ext ≤ ext_max',I('jExt'),'mm',I('jExtMax'));

  /* ---- Summary meta ---- */
  const stab=checks.find(c=>c.mode==='fos');
  const util=checks.filter(c=>c.mode!=='fos').map(c=>c.ratio);
  const overall=Math.max(...util);
  const allSafe=checks.every(c=>c.status==='PASS');
  if(I('tubef')<1.0)warnings.push({type:'warn',msg:'Used/rental tube: SWL_eff = '+SWL.toFixed(2)+' kN.'});
  if(secType===3)warnings.push({type:'warn',msg:'Timber infeasible for slab joists — aluminium secondary auto-substituted.'});
  if(pType===3)warnings.push({type:'warn',msg:'Timber infeasible for beam purlins — aluminium secondary auto-substituted.'});
  return {nodes,checks,warnings,meta:{secText,pText,overall,allSafe,
    config:{gx,gy:V.slab_gy,s:V.joist_sp,bx:V.beam_gx,by,p:V.purlin_sp,sole:V.sole,SWL,P:V.Psl,Pbm:V.Pbm,FoS:stab?stab.value:0}}};
}
if(typeof module!=='undefined')module.exports={compute,INPUT_DEFS,LEDGERS};
