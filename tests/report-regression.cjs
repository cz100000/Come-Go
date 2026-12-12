// V5.76. Run locally: node tests/report-regression.cjs /private/path/backup.json 2026-12-12
// Do not commit the backup. Node >= 18.
const fs=require('node:fs');const path=require('node:path');
function mockHarness(src,imported,backup,cutoff){
 const elems=new Map(),storage=new Map(),el=()=>({classList:{add(){},remove(){},toggle(){},contains(){return false}},setAttribute(){},addEventListener(){},innerHTML:"",textContent:"",value:"",style:{},appendChild(){}});
 const doc={getElementById(id){if(!elems.has(id))elems.set(id,el());return elems.get(id)},querySelector(){return null},querySelectorAll(){return[]},body:el(),head:el(),createElement:el,addEventListener(){}};
 class FixedDate extends Date{constructor(...a){super(...(a.length?a:[cutoff+"T12:00:00Z"]))}static now(){return +new Date(cutoff+"T12:00:00Z")}}
 class MockBlob{constructor(parts,opts){this.parts=parts;this.type=opts?.type}}class MockFile extends MockBlob{constructor(parts,name,opts){super(parts,opts);this.name=name}}
 class Enc{encode(s){return Uint8Array.from(unescape(encodeURIComponent(s)),c=>c.charCodeAt(0))}}
 const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
 const code=imported+"\n"+src.replace("let state=loadState();","let state=providedState;");
 const api=new Function("providedState","document","Date","Blob","File","localStorage","TextEncoder",code+"\nreturn {runReportConsistencyTests,dayResult,monthResult,yearResult,vacationResultForYear,buildDayReportModel,buildMonthReportModel,buildYearReportModel,buildVacationReportModel,dayReport,monthReport,yearReport,vacationReport,createReportPdfFile,createVacationReportPdfFile,makeWorkbook,validateBackupEnvelope,createBackupPayload,compactState,expandCompact,migrateState,saveState,loadState,ensureHolidayYears,getState:()=>state,setState:v=>{state=v;calculationCache=null;calculationRevision++},formatDuration,pdfEscape,"+(src.includes("function reportPresentation(")?"reportPresentation,reportPdfFile,pdfWrapFull,pdfReportPages,reportTableHtml,reportMetricHtml,renderMobileReport,uiState,allTimeResult,":"")+"};")(JSON.parse(JSON.stringify(backup.state)),doc,FixedDate,MockBlob,MockFile,localStorage,Enc);
 return{api,doc,storage,FixedDate};
}
function executeRegression(src,imported,backup,cutoff,oldSrc){
 const {api,doc,FixedDate}=mockHarness(src,imported,backup,cutoff);
 const assert=(cond,msg)=>{if(!cond)throw Error(msg)};
 const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
 const original=canon(api.getState()),old=oldSrc?mockHarness(oldSrc,imported,backup,cutoff).api:null;
 const prior=old?old.runReportConsistencyTests():null,core=api.runReportConsistencyTests();
 assert(core.ok,'Central consistency: '+core.failures.join('; '));if(prior)assert(canon(prior.years)===canon(core.years),'Year values changed');
 const counts={days:0,months:0,years:0,vacation:0,pdfs:0,htmlCells:0,pdfCells:0,mobile:0};
 const str=part=>part.parts?part.parts.map(str).join(''):typeof part==='string'?part:Array.from(part).map(x=>String.fromCharCode(x)).join('');
 const htmlEsc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 function testPresentation(model,open,mobile){
  const p=api.reportPresentation(model);open();const html=doc.getElementById("printReport").innerHTML;
  assert(html.includes(`<strong>${htmlEsc(p.closingValue)}</strong>`),'HTML balance '+p.title);
  for(const [label,val] of p.metrics){assert(html.includes(`<span>${htmlEsc(label)}</span><b class="wrap">${htmlEsc(val)}</b>`),'HTML metric '+p.title+' '+label);counts.htmlCells++}
  const tables=[...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map(m=>m[1]);assert(tables.length===p.sections.length,'HTML section count');for(let s=0;s<p.sections.length;s++){const section=p.sections[s],rows=[...tables[s].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(m=>[...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(v=>v[1]));if(section.rows.length){assert(canon(rows)===canon(section.rows.map(row=>row.map(htmlEsc))),'HTML wrong row/column '+p.title);counts.htmlCells+=section.rows.reduce((n,row)=>n+row.length,0)}}
  const pdf=str(api.reportPdfFile(p));assert(pdf.startsWith('%PDF-1.4')&&pdf.includes('%%EOF'),'PDF structure');
  const startXref=Number(pdf.match(/startxref\n(\d+)\n%%EOF$/)?.[1]);assert(pdf.slice(startXref,startXref+4)==='xref','PDF xref pointer');
  const tokens=[...pdf.matchAll(/Tm \(((?:\\.|[^\\)])*)\) Tj ET/g)].map(m=>m[1]);const set=new Set(tokens);
  assert(set.has(api.pdfEscape(p.closingValue)),'PDF balance '+p.title);
  const W=(p.kind==='day'?595.28:841.89)-60;
  const sections=[{columns:[{label:'Kennzahl',width:W*.59},{label:'Wert',width:W*.41}],rows:p.metrics},...p.sections];
  for(const s of sections){const tw=s.columns.reduce((n,c)=>n+c.width,0);for(const row of s.rows){for(let i=0;i<row.length;i++){const lines=api.pdfWrapFull(row[i],s.columns[i].width*W/tw-12,7.2);assert(lines.join('')===String(row[i]).replace(/\r\n?|\n/g,'').replace(/\t/g,' '),'PDF wrapping lost content');for(const line of lines)assert(set.has(api.pdfEscape(line)),'PDF missing wrapped cell '+p.title);counts.pdfCells++}}}

  // Parse row commands in PDF order. Compare each cell to its original column,
  // including multi-line cells and row continuations across page breaks.
  const rowTokens=[...pdf.matchAll(/BT \/F1 7\.2 Tf 0 g 1 0 0 1 ([\d.]+) ([\d.]+) Tm \(((?:\\.|[^\\)])*)\) Tj ET/g)].map(m=>({x:Number(m[1]),y:Number(m[2]),text:m[3]}));
  let cursor=0;
  for(const s of sections){
   const tw=s.columns.reduce((n,c)=>n+c.width,0),bounds=[30];
   for(const c of s.columns)bounds.push(bounds.at(-1)+c.width*W/tw);
   for(const row of s.rows.length?s.rows:[['Keine Einträge vorhanden.']]){
    const expected=s.columns.map((c,i)=>api.pdfWrapFull(row[i]??'',c.width*W/tw-12,7.2).map(api.pdfEscape));
    const n=expected.reduce((sum,c)=>sum+c.length,0),actual=s.columns.map(()=>[]);
    for(const t of rowTokens.slice(cursor,cursor+n)){const col=bounds.findIndex((x,i)=>i<s.columns.length&&t.x>=x&&t.x<bounds[i+1]);assert(col>=0,'PDF column outside table '+p.title);assert(t.y>=44&&t.y<(p.kind==='day'?841.89:595.28),'PDF text outside page');actual[col].push(t.text)}
    assert(canon(expected)===canon(actual),'PDF wrong row/column '+p.title);
    cursor+=n;
   }
  }
  assert(cursor===rowTokens.length,'PDF unexpected table cells '+p.title);
  counts.pdfs++;
  if(mobile){api.uiState.mobileReportType=model.kind;api.uiState.mobileReportYear=model.result.year;api.uiState.mobileReportMonth=model.result.month;api.renderMobileReport();const mobileHtml=doc.getElementById("mobileReportContent").innerHTML;assert(mobileHtml===api.reportMetricHtml(p,true)+p.sections.map(api.reportTableHtml).join(''),'Mobile output mismatch');counts.mobile++}
 }
 for(let d=new FixedDate(2022,10,1,12),end=new FixedDate(cutoff+"T12:00:00Z");d<=end;d.setDate(d.getDate()+1)){
  const k=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,model=api.buildDayReportModel(k);
  if(old){const q=old.dayResult(k),r=model.result;assert(canon(q.calc)===canon(r.calc)&&q.balance===r.balance,'Daily values changed '+k)}
  testPresentation(model,()=>api.dayReport(k),false);counts.days++;
 }
 for(let y=2022;y<=Number(cutoff.slice(0,4));y++){
  testPresentation(api.buildYearReportModel(y),()=>api.yearReport(y),true);counts.years++;
  testPresentation(api.buildVacationReportModel(y),()=>api.vacationReport(y),true);counts.vacation++;
  for(let m=y===2022?10:0;m<=(y===Number(cutoff.slice(0,4))?Number(cutoff.slice(5,7))-1:11);m++){testPresentation(api.buildMonthReportModel(y,m),()=>api.monthReport(y,m),true);counts.months++}
 }
 assert(canon(api.getState())===original,'Reports modified data');
 const b=api.createBackupPayload();assert(b.dayCount===backup.dayCount&&b.recordCount===backup.recordCount,'Backup counts');assert(canon(api.validateBackupEnvelope(b).state)===original,'Backup round trip');
 let bad=false;try{api.validateBackupEnvelope({...b,recordCount:b.recordCount+1})}catch(e){bad=true}assert(bad,'Invalid backup not rejected');
 const packed=api.compactState(api.getState());const expanded=api.expandCompact(packed);assert(canon(expanded.days)===canon(api.getState().days),'Compact round trip');
 const loaded=api.migrateState(expanded);assert(canon(loaded.days)===canon(api.getState().days),'Migration changes day records');
 assert(api.saveState({force:true}),'Local persistence');const reload=api.loadState();assert(canon(reload.days)===canon(api.getState().days),'Local reload changes data');
 const book=str(api.makeWorkbook());assert(book.startsWith('PK\x03\x04'),'XLSX zip signature');assert(book.includes('xl/worksheets/sheet7.xml')&&book.includes('Gesamte Nettoarbeitszeit'),'XLSX contents');
 const total=api.allTimeResult();assert(total.totals.net-total.totals.target===total.totals.diff,'Overall totals');assert(total.closing===core.years.at(-1).closingBalance,'Overall closing');
 const q=api.reportPresentation(api.buildDayReportModel(cutoff));q.sections.push({title:'Langer Test',columns:[{label:'Text',width:400}],rows:[['Ein sehr langer Text ohne Informationsverlust. '.repeat(400)]]});const pages=api.pdfReportPages(q);assert(pages.length>2,'Long row did not paginate');
 return {counts,core:core.years.map(x=>({year:x.year,closing:x.closingBalance})),backup:{days:b.dayCount,entries:b.recordCount},xlsxBytes:book.length,longRowPages:pages.length,closing:total.closing};
}
const root=path.join(__dirname,'..');const backup=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));const cutoff=process.argv[3]||backup.exportedAt.slice(0,10);const result=executeRegression(fs.readFileSync(path.join(root,'app.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'reporting.js'),'utf8'),fs.readFileSync(path.join(root,'imported-data.js'),'utf8'),backup,cutoff,null);console.log(JSON.stringify(result,null,2));
