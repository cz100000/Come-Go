// V5.89: synthetic period and report regression. Run: node tests/period-v589.cjs
const fs=require('node:fs'),path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8'),report=fs.readFileSync(path.join(__dirname,'..','reporting.js'),'utf8');
const els=new Map(),storage=new Map(),el=()=>({dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false}},setAttribute(){},removeAttribute(){},querySelector(){return null},querySelectorAll(){return[]},addEventListener(){},innerHTML:"",textContent:"",value:"",hidden:false,style:{},closest(){return null},appendChild(o){if(o)o.parentElement=this}});
const filter=el();filter.querySelector=()=>el();
const doc={getElementById(id){if(!els.has(id))els.set(id,el());return els.get(id)},querySelector(s){return s==='.chart-filter'?filter:null},querySelectorAll(){return[]},addEventListener(){},body:el()};
class D extends Date{constructor(...a){super(...(a.length?a:["2026-07-08T12:00:00"]))}static now(){return +new Date("2026-07-08T12:00:00")}}
const state={days:{"2026-07-06":{date:"2026-07-06",entries:[{type:"in",actual:"08:00",logged:"08:00"},{type:"out",actual:"17:00",logged:"17:00"}],pauseMinutes:30}},settings:{countdownEnabled:true,targetRules:[{from:"2022-11-01",minutes:468}],holidayRegionRules:[{from:"2022-11-01",region:"HE"}],startBalanceMinutes:0,freeChristmasEve:true,freeNewYearsEve:true}};
class MockBlob{constructor(parts,opts){this.parts=parts;this.type=opts?.type}}class MockFile extends MockBlob{constructor(parts,name,opts){super(parts,opts);this.name=name}}
const code="const IMPORTED=[],IMPORTED_BY_DATE={};\n"+app.replace("let state=loadState();","let state=providedState;")+"\n"+report+"\nreturn {renderPeriod86,uiState,overallResult88,allTimeResult,buildOverallReportModel,reportPresentation,pdfReportPages,reportPdfFile,openContextReport,renderTimesContext,renderOvertimeChart,chartScale89,chartTick89,periodChart89,vacationChartAxis,renderHistoryChart};";
const a=new Function("providedState","document","Date","localStorage","Blob","File",code)(state,doc,D,{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},MockBlob,MockFile);
const check=(v,m)=>{if(!v)throw Error(m);console.log("PASS "+m)},E=id=>doc.getElementById(id);
for(const [v,k,n] of [["week","2026-07-06",5],["month","2026-07-01",5],["year","2026-01-01",12]]){a.uiState.currentView=v;a.renderPeriod86(v,k);const html=E("timesContent").innerHTML;check((html.match(/data-period-pick="/g)||[]).length===n,v+" slots "+n);check(!html.includes("#e2e5e9")&&!html.includes("period88-legend"),v+" future slots empty");check(html.includes("Voransicht und PDF-Ausgabe"),v+" report button");a.openContextReport();check(a.uiState.mobilePresentation.kind===v,v+" report preview");}
state.settings.showWeekends=true;a.renderPeriod86("week","2026-07-06");check((E("timesContent").innerHTML.match(/data-period-pick="/g)||[]).length===7,"seven days with weekend");
const r=a.overallResult88(),t=a.allTimeResult();check(r.workedMinutes===t.totals.net&&r.targetMinutes===t.totals.target&&r.periodDelta===t.totals.diff&&r.closingBalance===t.closing,"overall matches ledger");
check(r.years.reduce((n,y)=>n+y.annualDelta,0)===r.periodDelta,"sum of annual deltas");
const p=a.reportPresentation(a.buildOverallReportModel());check(p.kind==="overall"&&p.sections[0].rows.length===5,"overall presentation");check(a.pdfReportPages(p).length>0,"overall PDF pages");check(a.reportPdfFile(p).name.includes("_Gesamt_"),"overall PDF filename");
a.uiState.currentView="history";a.renderTimesContext();check(E("timesPeriodBar86").hidden===false&&E("timesChartArea").hidden===false,"overall tab and chart visible");a.openContextReport();check(a.uiState.mobilePresentation.kind==="overall","overall mobile preview");
for(const values of [[0],[1,-1],[0,152,-13],[308,440],[-1771,1835],[24596],[-1000],[-100000,100000]]){
 const q=a.chartScale89(values);check(q.min<=Math.min(0,...values)&&q.max>=Math.max(0,...values)&&q.ticks.includes(0),"axis includes values and zero "+values);
 check(q.ticks.length<=7&&new Set(q.ticks.map(a.chartTick89)).size===q.ticks.length,"unique ticks "+values);
}
const psvg=a.periodChart89([{title:"future",label:"Fr",value:null,status:"Zukünftig"},{title:"zero",label:"Do",value:0},{title:"negative",label:"Mi",value:-13}]);
check((psvg.match(/<rect /g)||[]).length===4&&psvg.includes("<circle")&&!psvg.includes("#e2e5e9"),"zero marker, negative rectangle, future hit only");
a.renderOvertimeChart();check(E("overtimeChart").innerHTML.includes("<polyline")&&!E("overtimeChart").innerHTML.includes("chart-bar"),"history line only");
const q=a.vacationChartAxis(18);check(q.max>=18&&q.ticks[0]===0&&q.ticks.length<=7,"vacation common scale");
console.log("V5.89 period regression passed");
