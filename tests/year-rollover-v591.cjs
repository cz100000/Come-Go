// V5.91 synthetic rollover regression; run: node tests/year-rollover-v591.cjs
// Optional private reference backup path: node tests/year-rollover-v591.cjs /path/to/backup.json
const fs=require('node:fs'),path=require('node:path');
const {TextEncoder,TextDecoder}=require('node:util');
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8'),report=fs.readFileSync(path.join(__dirname,'..','reporting.js'),'utf8');
const copy=v=>JSON.parse(JSON.stringify(v));
const initial=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],'utf8')).state:{days:{},settings:{targetMinutes:468,targetRules:[{from:'2022-11-01',minutes:468}],holidayRegionRules:[{from:'2022-11-01',region:'HE'}],vacationEntitlements:{2026:{days:30,carryover:0}},freeChristmasEve:true,freeNewYearsEve:true,importDataVersion:5,startBalanceMinutes:0}};
const storage=new Map(),elements=new Map();let now='2026-12-13T12:00:00',fail=false,opened=null,opens=0,refreshes=0,notices=[];
const el=()=>({dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},setAttribute(){},addEventListener(){},innerHTML:'',textContent:'',value:'',hidden:false,style:{},querySelector(){return null},querySelectorAll(){return[]},closest(){return null}});
const doc={hidden:false,getElementById(id){if(!elements.has(id))elements.set(id,el());return elements.get(id)},querySelector(s){return s==='.modal.open'&&opened?{id:opened}:null},querySelectorAll(){return[]},body:el(),head:el(),createElement:el,addEventListener(){},contains(){return false}};
class D extends Date{constructor(...a){super(...(a.length?a:[now]))}static now(){return +new Date(now)}}
class MockBlob{constructor(parts,opts){this.parts=parts;this.type=opts?.type}}class MockFile extends MockBlob{constructor(parts,name,opts){super(parts,opts);this.name=name}}
const setDate=d=>now=d+'T12:00:00';
const hooks={open:id=>{opened=id;opens++},close:()=>{opened=null},refresh:()=>refreshes++,toast:s=>notices.push(s)};
const code="const IMPORTED=[],IMPORTED_BY_DATE={};\n"+app.replace("let state=loadState();","let state=providedState;")+"\n"+report+"\nopenModal=hooks.open;closeModal=hooks.close;refreshAllDerivedViews=hooks.refresh;showToast=hooks.toast;hideToast=()=>{};return {state,yearResult,dayResult,overallResult88,createBackupPayload,validateBackupEnvelope,migrateState,loadState,runReportConsistencyTests,vacationYearOptions,vacationResultForYear,buildVacationReportModel,buildYearReportModel,reportPresentation,pdfReportPages,mobileReportHtml,makeWorkbook,weekReportResult,isoWeekLabel,recordCarry91,carryProposal91,carryStatus91,recordCarryExpiry91,expirySignature91,rollover91,rolloverTick91,requestCloseModal,confirmCarry91,ensureHolidayYears};";
const a=new Function("providedState","document","Date","localStorage","console","hooks","Blob","File","TextEncoder",code)(copy(initial),doc,D,{getItem:k=>storage.get(k)??null,setItem:(k,v)=>{if(fail)throw Error('quota');storage.set(k,String(v))},removeItem:k=>storage.delete(k)},{error(){},warn(){},log(){}},hooks,MockBlob,MockFile,TextEncoder);
const check=(v,m)=>{if(!v)throw Error(m);console.log('PASS '+m)},vac=(k,half=false)=>a.state.days[k]={date:k,entries:[],pauseMinutes:0,absence:'Urlaub',absenceCode:'vacation',absenceDuration:half?'half':'full',holiday:null};
const E=id=>doc.getElementById(id);
const before=JSON.stringify(a.state.days),baseline=a.overallResult88().closingBalance;
check(a.vacationYearOptions().includes(2027)&&a.vacationResultForYear(2027).ent.days===30,'future year selectable and default 30');
const prop=a.carryProposal91(2027);
check(prop.days===(process.argv[2]?16.5:30),'prior-year proposal');
check(!a.recordCarry91(2027,16.5,'2027-03-31',prop.signature),'no confirmation before Jan 1');
check(JSON.stringify(a.state.days)===before&&a.overallResult88().closingBalance===baseline,'no historical changes');
a.rollover91.ready=true;a.rollover91.date='2026-12-31';setDate('2027-01-01');
opened='dayModal';a.rolloverTick91();check(opened==='dayModal'&&opens===0,'no interruption of editor');
opened=null;a.rolloverTick91();check(opened==='carryModal91'&&E('carryDays91').value===String(prop.days),'Jan 1 prompt with proposal');
a.requestCloseModal('carryModal91');a.rolloverTick91();check(opened===null&&opens===1,'Later defers without blocking');
a.rolloverTick91(true);check(opened==='carryModal91'&&opens===2,'next foreground prompts again');
check(!a.recordCarry91(2027,16.5,'2027-02-31',prop.signature),'invalid deadline rejected');
check(!a.recordCarry91(2027,16.25,'2027-03-31',prop.signature),'invalid fraction rejected');
check(!a.recordCarry91(2027,16.5,'2027-03-31','stale'),'stale proposal rejected');
const prior=JSON.stringify(a.state.settings);fail=true;check(!a.recordCarry91(2027,16.5,'2027-03-31',prop.signature)&&JSON.stringify(a.state.settings)===prior,'failed storage rolls back');fail=false;
E('carryDays91').value='16.5';a.confirmCarry91();check(opened===null&&a.vacationResultForYear(2027).total===46.5,'explicit confirmation saves and closes');
const confirmed=a.state.settings.vacationYearReviews91[2027].confirmedAt;
a.rolloverTick91(true);check(opened===null&&opens===2,'confirmed year no repeated dialog');
check(a.recordCarry91(2027,16.5,'2027-03-31',prop.signature)&&a.vacationResultForYear(2027).total===46.5&&a.state.settings.vacationYearReviews91[2027].confirmedAt===confirmed,'confirmation idempotent');
const restored=a.migrateState(a.validateBackupEnvelope(copy(a.createBackupPayload())).state);
check(restored.settings.vacationYearReviews91[2027].days===16.5&&restored.settings.vacationYearReviews91[2027].deadline==='2027-03-31','JSON validation and migration retain review');
check(a.loadState().settings.vacationYearReviews91[2027].confirmedAt===confirmed,'local reload retains review');
for(let i=4;i<=25;i++){const k='2027-01-'+String(i).padStart(2,'0'),w=new Date(k+'T12:00:00').getDay();if(w>=1&&w<=5)vac(k)}
vac('2027-01-26');vac('2027-04-01');
let q=a.vacationResultForYear(2027);check(q.carryUsed===16.5&&q.allocations['2027-01-26'].carry===0.5&&q.allocations['2027-01-26'].annual===0.5,'chronological priority and fractional split');
check(q.allocations['2027-04-01'].carry===0,'post-deadline annual quota');
delete a.state.days['2027-01-25'];delete a.state.days['2027-01-26'];
setDate('2027-03-10');a.rolloverTick91();check(a.carryStatus91(2027).expiring&&notices.some(s=>s.includes('Resturlaub bis')),'deadline reminder');
setDate('2027-03-31');q=a.vacationResultForYear(2027);check(q.carryRemaining===1.5&&q.carryPending===0,'deadline inclusive');
setDate('2027-04-01');q=a.vacationResultForYear(2027);check(q.carryPending===1.5&&q.totalRemaining===29&&q.carryRemaining===0,'expired remainder not available, review pending');
check(!a.recordCarryExpiry91(2027,'stale'),'stale expiry rejected');
check(a.recordCarryExpiry91(2027,a.expirySignature91(2027,q)),'explicit expiry confirmation');
q=a.vacationResultForYear(2027);check(q.carryForfeited===1.5&&q.carryPending===0&&q.ent.carryover===16.5,'forfeiture recorded without deleting original grant');
check(a.carryProposal91(2028).days===29,'expired carry not transferred again');
const p=a.reportPresentation(a.buildVacationReportModel(2027));check(p.metrics.some(x=>x[0]==='Verfall bestätigt')&&a.pdfReportPages(p).length>0&&a.mobileReportHtml(p).includes('Verfall bestätigt'),'vacation report and PDF commands');
check(a.runReportConsistencyTests().ok,'central report consistency');
vac('2026-12-16');check(a.carryStatus91(2027).changed&&a.vacationResultForYear(2027).ent.carryover===16.5,'retroactive change flagged, not overwritten');
setDate('2028-01-01');a.rolloverTick91();check(opened==='carryModal91'&&E('carryTitle91').textContent.includes('2028'),'next annual cycle');
const pr28=a.carryProposal91(2028);check(a.recordCarry91(2028,0,'2028-03-31',pr28.signature)&&!a.carryStatus91(2028).pending,'zero carry requires confirmation');
check(a.vacationResultForYear(2028).ent.days===30,'next year retains default 30');
check(a.isoWeekLabel(a.weekReportResult('2026-12-28').calendarStart)==='KW 53 / 2026'&&a.isoWeekLabel(a.weekReportResult('2027-01-04').calendarStart)==='KW 01 / 2027','ISO cross-year weeks');
const x=a.makeWorkbook().parts[0],view=new DataView(x.buffer,x.byteOffset,x.byteLength),decoder=new TextDecoder(),entries=new Map();let i=0;
while(view.getUint32(i,true)===0x04034b50){const size=view.getUint32(i+18,true),nl=view.getUint16(i+26,true),extra=view.getUint16(i+28,true),start=i+30+nl+extra;entries.set(decoder.decode(x.subarray(i+30,i+30+nl)),decoder.decode(x.subarray(start,start+size)));i=start+size}
check(entries.get('xl/workbook.xml').includes('Urlaubskonten')&&entries.get('xl/worksheets/sheet10.xml').includes('Verfall bestätigt'),'Excel ZIP with central leave accounts');
console.log('V5.91 rollover regression passed');
