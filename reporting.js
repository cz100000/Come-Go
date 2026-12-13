// V5.77 – one presentation model, passive HTML and PDF renderers.
function reportPresentation(model){
 const r=model.result,dur=v=>formatDuration(v,{signed:false}),delta=v=>formatDuration(v),dc=formatDayCount,vd=formatVacationDays,date=k=>formatDate(k,{day:'2-digit',month:'2-digit',year:'numeric'});
 const col=(label,width,align='left')=>({label,width,align});
 const section=(title,columns,rows)=>({title,columns,rows:rows.map(row=>row.map(v=>String(v??'')))});
 const note=dr=>[dr.note,dr.absenceNote&&dr.absenceNote!==dr.note?dr.absenceNote:'',dr.reviewLabel].filter(Boolean).join('\n');
 const absence=dr=>dr.day.absence?`${dr.day.absence} (${dr.absenceDuration==='half'?'½ Tag':'ganzer Tag'})`:dr.day.holiday||'–';
 const p={kind:model.kind,title:model.title,subtitle:model.subtitle,periodLabel:model.periodLabel,signature:state.settings.reportSignature!==false,employeeName:state.settings.employeeName||'Arbeitszeitnachweis',createdAt:new Date().toISOString(),metrics:[],sections:[]};
 if(model.kind==='day'){
  p.closingLabel='Zeitkontostand nach diesem Tag';p.closingValue=delta(r.balance);
  p.metrics=[['Tagesstatus',r.status],['Bruttoarbeitszeit',dur(r.calc.gross)],['Nettoarbeitszeit',dur(r.metric.net)],['Sollzeit',dur(r.metric.target)],['Tagesdifferenz',delta(r.metric.diff)],['Plan-Sollzeit',dur(r.calc.target)],['Gebuchte Unterbrechung',`${r.bookedPause} Min.`],['Erfasste manuelle Pause',`${r.calc.enteredPause} Min.`],['Angerechnete manuelle Pause',`${r.metric.pause} Min.`],['Abwesenheit',absence(r)],['Herkunft / Änderung',r.day.edited?'Nachträglich geändert':r.day.sourceYear?`Import ${r.day.sourceYear}`:'Lokale Erfassung']];
  if(!r.calc.counted)p.metrics.push(['Zeitkonto','Tag noch nicht verrechnet']);if(r.provisionalNet!==null)p.metrics.push(['Abgeschlossene Intervalle (vorläufig)',dur(r.provisionalNet)]);
  p.sections.push(section('Buchungen',[col('Nr.',36,'right'),col('Art',70),col('Tatsächlich',80,'right'),col('Dokumentiert',90,'right'),col('Herkunft',160)],r.entries.map(e=>[e.index+1,e.type==='in'?'Kommen':'Gehen',e.actual||'–',e.logged||'–',e.source])));
  if(note(r))p.sections.push(section('Kommentare und Prüfstatus',[col('Eintrag',480)],[[note(r)]]));
 }else if(model.kind==='week'){
  p.closingLabel=r.monthKey?'Zeitkonto am Abschnittsende / Stichtag':'Zeitkonto am Wochenende / Stichtag';p.closingValue=delta(r.closingBalance);
  p.metrics=[[r.monthKey?'Zeitkonto Abschnittsanfang':'Zeitkonto Wochenanfang',delta(r.openingBalance)],[r.monthKey?'Veränderung im Abschnitt':'Veränderung in der Woche',delta(r.periodDelta)],['Sollzeit',dur(r.targetMinutes)],['Nettozeit',dur(r.workedMinutes)],['Angerechnete manuelle Pause',dur(r.pauseMinutes)],['Urlaub genommen',dc(r.vacationTaken)],['Urlaub geplant',dc(r.vacationPlanned)],['Krankheitstage',dc(r.sickDays)],['Zeitausgleichstage',dc(r.timeOffDays)],['Sonstige Abwesenheiten',dc(r.otherAbsenceDays)],['Unvollständige Tage',String(r.incompleteDays)],['Fehlende Tage',String(r.missingDays)]];
  p.sections.push(section('Tagesübersicht',[col('Datum',63),col('Status / Abwesenheit',120),col('Kommen',60,'right'),col('Gehen',60,'right'),col('Man. Pause (Min.)',55,'right'),col('Netto',51,'right'),col('Soll',48,'right'),col('Diff.',53,'right'),col('Zeitkonto',66,'right'),col('Notiz',156)],r.days.map(dr=>[date(dr.date),[dr.status,absence(dr)==='–'?'':absence(dr)].filter(Boolean).join(' / '),dr.entries.filter(e=>e.type==='in').map(e=>e.logged).join(', ')||'–',dr.entries.filter(e=>e.type==='out').map(e=>e.logged).join(', ')||'–',String(dr.metric.pause),dur(dr.metric.net),dur(dr.metric.target),delta(dr.metric.diff),delta(dr.balance),note(dr)])));
  if(r.plannedVacationDays.length)p.sections.push(section('Geplanter Urlaub nach Stichtag',[col('Datum',100),col('Urlaubstage',80,'right'),col('Kontingent',160),col('Notiz',340)],r.plannedVacationDays.map(d=>[date(d.date),dc(d.units),d.quota,d.note])));
 }else if(model.kind==='month'){
  p.closingLabel='Zeitkonto Monatsende / Stichtag';p.closingValue=delta(r.closingBalance);
  p.metrics=[['Zeitkonto Monatsanfang',delta(r.openingBalance)],['Veränderung im Monat',delta(r.periodDelta)],['Sollzeit',dur(r.targetMinutes)],['Nettozeit',dur(r.workedMinutes)],['Angerechnete manuelle Pause',dur(r.pauseMinutes)],['Urlaub genommen',dc(r.vacationTaken)],['Urlaub geplant',dc(r.vacationPlanned)],['Urlaub gesamt',dc(r.vacationTotal)],['Krankheitstage',dc(r.sickDays)],['Zeitausgleichstage',dc(r.timeOffDays)],['Sonstige Abwesenheiten',dc(r.otherAbsenceDays)],['Unvollständige Tage',String(r.incompleteDays)],['Fehlende Tage',String(r.missingDays)]];
  p.sections.push(section('Tagesübersicht',[col('Datum',63),col('Status / Abwesenheit',120),col('Kommen',60,'right'),col('Gehen',60,'right'),col('Man. Pause (Min.)',55,'right'),col('Netto',51,'right'),col('Soll',48,'right'),col('Diff.',53,'right'),col('Zeitkonto',66,'right'),col('Notiz',156)],r.days.map(dr=>[date(dr.date),[dr.status,absence(dr)==='–'?'':absence(dr)].filter(Boolean).join(' / '),dr.entries.filter(e=>e.type==='in').map(e=>e.logged).join(', ')||'–',dr.entries.filter(e=>e.type==='out').map(e=>e.logged).join(', ')||'–',String(dr.metric.pause),dur(dr.metric.net),dur(dr.metric.target),delta(dr.metric.diff),delta(dr.balance),note(dr)])));
  if(r.plannedVacationDays.length)p.sections.push(section('Geplanter Urlaub nach Stichtag',[col('Datum',100),col('Urlaubstage',80,'right'),col('Kontingent',160),col('Notiz',340)],r.plannedVacationDays.map(d=>[date(d.date),dc(d.units),d.quota,d.note])));
 }else if(model.kind==='year'){
  p.closingLabel='Zeitkonto Jahresende / Stichtag';p.closingValue=delta(r.closingBalance);
  p.metrics=[['Zeitkonto Jahresanfang',delta(r.openingBalance)],['Veränderung im Jahr',delta(r.annualDelta)],['Sollzeit Jahr',dur(r.targetMinutes)],['Nettoarbeitszeit Jahr',dur(r.workedMinutes)],['Angerechnete manuelle Pause',dur(r.pauseMinutes)],['Urlaub genommen',dc(r.vacationTaken)],['Urlaub geplant',dc(r.vacationPlanned)],['Urlaub gesamt',dc(r.vacationUsed)],['Urlaub verbleibend',vd(r.vacationRemaining)],['Krankheitstage',dc(r.sickDays)],['Zeitausgleichstage',dc(r.timeOffDays)],['Sonstige Abwesenheiten',dc(r.otherAbsenceDays)],['Unvollständige Tage',String(r.incompleteDays)],['Fehlende Tage',String(r.missingDays)]];
  if(r.year>=2027){p.metrics.push(['Übertragsfrist',date(r.vacation.deadline)],['Übertrag zur Fristprüfung',vd(r.vacation.carryPending)],['Verfall bestätigt',vd(r.vacation.carryForfeited)]);}
  p.sections.push(section('Monatsübersicht',[col('Monat',80),col('Anfang',63,'right'),col('Soll',61,'right'),col('Netto',61,'right'),col('Man. Pause',54,'right'),col('Diff.',60,'right'),col('Ende',65,'right'),col('U genommen',65,'right'),col('U geplant',63,'right'),col('Krank',53,'right'),col('Zeit-\nausgleich',63,'right'),col('Sonstige',57,'right')],r.months.filter(m=>m.end>=TRACKING_START_DATE&&(m.start<=todayKey()||m.vacationPlanned>0)).map(m=>[new Intl.DateTimeFormat('de-DE',{month:'long'}).format(new Date(r.year,m.month,1)),delta(m.openingBalance),dur(m.targetMinutes),dur(m.workedMinutes),dur(m.pauseMinutes),delta(m.periodDelta),delta(m.closingBalance),dc(m.vacationTaken),dc(m.vacationPlanned),dc(m.sickDays),dc(m.timeOffDays),dc(m.otherAbsenceDays)])));
 }else if(model.kind==='overall'){
  p.closingLabel='Gesamtes Arbeitszeitkonto';p.closingValue=delta(r.closingBalance);
  p.metrics=[['Zeitkonto am Anfang',delta(r.openingBalance)],['Gesamtdifferenz',delta(r.periodDelta)],['Sollzeit',dur(r.targetMinutes)],['Nettoarbeitszeit',dur(r.workedMinutes)],['Angerechnete manuelle Pause',dur(r.pauseMinutes)],['Urlaub genommen',dc(r.vacationTaken)],['Krankheitstage',dc(r.sickDays)],['Zeitausgleichstage',dc(r.timeOffDays)],['Sonstige Abwesenheiten',dc(r.otherAbsenceDays)],['Unvollständige Tage',String(r.incompleteDays)],['Fehlende Tage',String(r.missingDays)]];
  p.sections.push(section('Jahresübersicht',[col('Jahr',55),col('Anfang',80,'right'),col('Soll',80,'right'),col('Netto',80,'right'),col('Man. Pause',70,'right'),col('Diff.',80,'right'),col('Ende',80,'right'),col('Urlaub',65,'right'),col('Krank',60,'right'),col('Zeitausgleich',75,'right')],r.years.map(y=>[y.year,delta(y.openingBalance),dur(y.targetMinutes),dur(y.workedMinutes),dur(y.pauseMinutes),delta(y.annualDelta),delta(y.closingBalance),dc(y.vacationTaken),dc(y.sickDays),dc(y.timeOffDays)])));
 }else if(model.kind==='vacation'){
  p.closingLabel='Gesamt verbleibend';p.closingValue=vd(r.totalRemaining);
  p.metrics=[['Jahresanspruch',vd(r.ent.days)],[`Übertrag ${r.year-1}`,vd(r.ent.carryover)],['Gesamtanspruch inkl. Übertrag',vd(r.total)],['Übertrag verbraucht',vd(r.carryUsed)],['Übertrag verbleibend',vd(r.carryRemaining)],['Genommen',vd(r.taken)],['Geplant',vd(r.planned)],['Verbleibend',vd(r.totalRemaining)]];
  if(r.year>=2027){const status=carryStatus91(r.year,r);p.metrics.push(['Übertragsfrist',date(r.deadline)],['Übertrag bestätigt',status.confirmed?'Ja':'Nein'],['Nach Frist zur Prüfung',vd(r.carryPending)],['Verfall bestätigt',vd(r.carryForfeited)],['Jahresanspruch verbleibend',vd(r.annualRemaining)]);}
  p.sections.push(section('Urlaubszeiträume',[col('Zeitraum',130),col('Status',80),col('Tage',45,'right'),col('Genommen',65,'right'),col('Geplant',60,'right'),col('Kontingent',125),col('Notiz',230)],model.rows.map((v,i)=>[v.period,v.status,dc(v.days),dc(r.records[i].takenUnits),dc(r.records[i].plannedUnits),v.quota,v.note])));
 }else throw Error('Unbekannter Berichtstyp');
 if(model.issues.length)p.sections.push(section('Prüfhinweise',[col('Datum',100),col('Hinweis',650)],model.issues.map(i=>[i.date?date(i.date):'–',i.label||String(i)])));
 return p;
}

function reportTableHtml(s){
 const head=s.columns.map(c=>`<th scope="col" class="${c.align==='right'?'num':''}">${esc(c.label)}</th>`).join('');
 const rows=s.rows.length?s.rows.map(row=>`<tr>${row.map((v,i)=>`<td class="${s.columns[i].align==='right'?'num':'wrap'}">${esc(v)}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${s.columns.length}">Keine Einträge vorhanden.</td></tr>`;
 return `<section class="report-section"><h3>${esc(s.title)}</h3><div class="report-table-scroll"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

function reportMetricHtml(p,mobile=false){
 return `<div class="hero${p.kind==='day'?' day-report-hero':''}"><span>${esc(p.closingLabel)}</span><strong>${esc(p.closingValue)}</strong></div><div class="${mobile?'mobile-report-metrics':'summary'}">${p.metrics.map(([label,value])=>`<div><span>${esc(label)}</span><b class="wrap">${esc(value)}</b></div>`).join('')}</div>`;
}

function showReportPresentation(p){
 uiState.printPresentation=p;reportShell(p.title,p.subtitle,reportMetricHtml(p),p.sections.map(reportTableHtml).join(''),p.kind==='vacation'||p.kind==='overall'?'year':p.kind);
}

function dayReport(k){openMobileReportFor('day',k)}
function monthReport(y,m){openMobileReportFor('month',y+'-'+pad(m+1))}
function yearReport(y){openMobileReportFor('year',String(y))}
function vacationReport(y){openMobileReportFor('vacation',String(y))}
function reportTiles(metrics){return metrics.map(([label,value])=>'<div class="report-tile"><span>'+esc(label)+'</span><b class="'+(String(value).startsWith('+')?'green':String(value).startsWith('-')?'red':'')+'">'+esc(value)+'</b></div>').join('')}
function mobileReportSection(s){
 const rows=s.rows.length?s.rows.map(row=>{
  if(s.columns.length===1)return '<div class="report-note">'+esc(row[0])+'</div>';
  if(s.title==='Prüfhinweise')return '<div class="report-note"><b>'+esc(row[0])+'</b><p>'+esc(row[1])+'</p></div>';
  const labels=s.columns.map(c=>c.label),headline=s.title==='Buchungen'?row[1]+' '+row[0]:row[0],keyIndex=labels.includes('Diff.')?labels.indexOf('Diff.'):labels.includes('Tage')?labels.indexOf('Tage'):labels.includes('Dokumentiert')?labels.indexOf('Dokumentiert'):-1;
  const subtitle=labels.includes('Status / Abwesenheit')?row[labels.indexOf('Status / Abwesenheit')]:labels.includes('Status')?row[labels.indexOf('Status')]:'';
  const cells=labels.map((label,i)=>'<div class="report-row-field"><dt>'+esc(label)+'</dt><dd>'+esc(row[i]||'–')+'</dd></div>').join('');
  return '<details class="report-detail-card"><summary><span><b>'+esc(headline)+'</b>'+(subtitle?'<small>'+esc(subtitle)+'</small>':'')+'</span>'+(keyIndex>=0?'<strong class="'+(String(row[keyIndex]).startsWith('-')?'red':String(row[keyIndex]).startsWith('+')?'green':'')+'">'+esc(row[keyIndex])+'</strong>':'')+'<i aria-hidden="true">›</i></summary><dl>'+cells+'</dl></details>';
 }).join(''):'<p class="report-note">Keine Einträge vorhanden.</p>';
 return '<section class="mobile-report-section-card"><h3 class="mobile-report-heading">'+esc(s.title)+'</h3>'+rows+'</section>';
}
function currentMobilePresentation(){
 const y=uiState.mobileReportYear,m=uiState.mobileReportMonth,t=uiState.mobileReportType,k=uiState.mobileReportDate;
 return reportPresentation(t==='day'?buildDayReportModel(k):t==='week'?buildWeekReportModel(k,uiState.mobileWeekMonth||null):t==='month'?buildMonthReportModel(y,m):t==='vacation'?buildVacationReportModel(y):t==='overall'?buildOverallReportModel():buildYearReportModel(y));
}
function mobileReportHtml(p){
 const priority={day:['Nettoarbeitszeit','Sollzeit','Tagesdifferenz','Angerechnete manuelle Pause'],week:['Nettozeit','Sollzeit',p.metrics.some(m=>m[0]==='Veränderung im Abschnitt')?'Veränderung im Abschnitt':'Veränderung in der Woche','Angerechnete manuelle Pause'],month:['Nettozeit','Sollzeit','Veränderung im Monat','Angerechnete manuelle Pause'],year:['Nettoarbeitszeit Jahr','Sollzeit Jahr','Veränderung im Jahr','Urlaub verbleibend'],overall:['Nettoarbeitszeit','Sollzeit','Gesamtdifferenz','Angerechnete manuelle Pause'],vacation:['Jahresanspruch','Genommen','Geplant','Verbleibend']}[p.kind]||[];
 const main=priority.map(k=>p.metrics.find(m=>m[0]===k)).filter(Boolean),rest=p.metrics.filter(m=>!priority.includes(m[0]));
 return '<div class="mobile-report-hero card"><span>'+esc(p.closingLabel)+'</span><strong class="'+(p.closingValue.startsWith('-')?'red':p.kind==='vacation'?'available-value':'green')+'">'+esc(p.closingValue)+'</strong><small>'+esc(p.subtitle)+'</small></div><div class="report-tiles">'+reportTiles(main)+'</div><details class="report-detail-card report-all-metrics"><summary><b>Weitere Kennzahlen</b><i aria-hidden="true">›</i></summary><dl>'+rest.map(([label,value])=>'<div class="report-row-field"><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl></details>'+p.sections.map(mobileReportSection).join('');
}
function renderMobileReport(){
 const p=currentMobilePresentation(),month=p.kind==='month',y=uiState.mobileReportYear,m=uiState.mobileReportMonth,k=uiState.mobileReportDate,now=new Date(),dateKind=p.kind==='day'||p.kind==='week';
 uiState.mobilePresentation=p;$('mobileReportTitle').textContent={day:'Tagesbericht',week:'Wochenbericht',month:'Monatsbericht',year:'Jahresbericht',vacation:'Urlaubsbericht',overall:'Gesamtbericht'}[p.kind];
 $('mobileReportPeriod').textContent=dateKind?(p.kind==='day'?formatDate(k,{day:'2-digit',month:'2-digit',year:'numeric'}):p.subtitle):month?new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(new Date(y,m,1)):String(y);
 $('mobileReportPrev').disabled=dateKind?k<=(p.kind==='week'?dateKey(weekStart(TRACKING_START_DATE)):TRACKING_START_DATE):month?`${y}-${pad(m+1)}`<=TRACKING_START_DATE.slice(0,7):y<=earliestYear();
 $('mobileReportNext').disabled=dateKind?k>=(p.kind==='week'?dateKey(weekStart(todayKey())):todayKey()):month?y===now.getFullYear()&&m===now.getMonth():y>=(p.kind==='vacation'?Math.max(...vacationYearOptions()):now.getFullYear());
 if(p.kind==='week'&&uiState.mobileWeekMonth){$('mobileReportTitle').textContent='Wochenabschnitt';$('mobileReportPrev').disabled=true;$('mobileReportNext').disabled=true;}
 if(p.kind==='overall'){$('mobileReportPeriod').textContent=p.subtitle;$('mobileReportPrev').disabled=true;$('mobileReportNext').disabled=true;}
 $('mobileReportContent').innerHTML=mobileReportHtml(p);
}
function printMobileReport(){showReportPresentation(uiState.mobilePresentation||currentMobilePresentation());window.print()}

function pdfWrapFull(value,width,size){
 const lines=[];for(const paragraph of String(value??'').replace(/\r\n?/g,'\n').replace(/\t/g,' ').split('\n')){
  if(!paragraph){lines.push('');continue}
  let rest=paragraph;
  while(rest){let n=0,lastSpace=-1;for(const ch of rest){if(n&&Math.max(pdfTextWidth(rest.slice(0,n+ch.length),size),pdfTextWidth(rest.slice(0,n+ch.length),size,true))*1.02>width)break;n+=ch.length;if(/\s/.test(ch))lastSpace=n}
   if(n<rest.length&&lastSpace>0)n=lastSpace;lines.push(rest.slice(0,n));rest=rest.slice(n);
  }
 }return lines;
}

function pdfAssertSupported(p){
 const strings=[p.title,p.subtitle,p.closingLabel,p.closingValue,p.employeeName,...p.metrics.flat(),...p.sections.flatMap(s=>[s.title,...s.columns.map(c=>c.label),...s.rows.flat()])];
 for(const s of strings)for(const ch of String(s??''))if((pdfWinAnsiByte(ch)===63&&ch!=='?')||(ch.charCodeAt(0)<32&&!/[\r\n\t]/.test(ch)))throw Error('Dieser Bericht enthält Zeichen außerhalb der PDF-Schrift. Bitte „Browser-Druck“ verwenden, damit keine Zeichen verloren gehen.');
}

function pdfReportPages(p){
 pdfAssertSupported(p);
 const portrait=p.kind==='day'||p.kind==='shadow',pageW=portrait?595.28:841.89,pageH=portrait?841.89:595.28,margin=34,tableW=pageW-2*margin,bottom=48,streams=[];
 const created=new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short'}).format(new Date(p.createdAt));
 let cmd,y,page=0;
 function finish(){if(cmd)streams.push({content:cmd.join('\n'),width:pageW,height:pageH})}
 function start(){
  finish();cmd=[];page++;y=pageH-34;
  for(const line of pdfWrapFull(p.employeeName,tableW-120,14)){pdfText(cmd,line,margin,y,14,true);y-=17}
  pdfText(cmd,`Erstellt: ${created}`,pageW-margin,pageH-34,8,false,'right');pdfText(cmd,`Seite ${page}`,pageW-margin,pageH-47,8,false,'right');
  y=Math.min(y,pageH-55);for(const line of pdfWrapFull(p.title,tableW,12)){pdfText(cmd,line,margin,y,12,true);y-=15}
  for(const line of pdfWrapFull(p.subtitle,tableW,8.5)){pdfText(cmd,line,margin,y,8.5);y-=12}
  pdfLine(cmd,margin,y,pageW-margin,y,.35,1.25);y-=16;pdfLine(cmd,margin,32,pageW-margin,32,.85,.5);pdfText(cmd,`App-Version ${APP_VERSION} · Seite ${page} · ${created}`,margin,20,8);
 }
 start();
 const heroLines=pdfWrapFull(p.closingLabel,tableW-160,10),heroH=Math.max(48,heroLines.length*13+22);if(y-bottom<heroH+15)start();
 pdfFillRect(cmd,margin,y-heroH,tableW,heroH,.945);pdfFillRect(cmd,margin,y-heroH,3,heroH,.32);
 heroLines.forEach((v,i)=>pdfText(cmd,v,margin+13,y-17-i*13,10));pdfText(cmd,p.closingValue,pageW-margin-12,y-30,22,true,'right');y-=heroH+13;
 const half=(tableW-10)/2;let metricIndex=0;
 const drawMetricHeading=()=>{pdfText(cmd,'Kennzahlen',margin,y-12,11,true);y-=19};drawMetricHeading();
 while(metricIndex<p.metrics.length){
  const pair=p.metrics.slice(metricIndex,metricIndex+2).map(([label,value])=>({label:pdfWrapFull(label,half-20,9),value:pdfWrapFull(value,half-20,12)}));
  const rowH=Math.max(...pair.map(v=>v.label.length*11+v.value.length*14+15));
  if(y-bottom<rowH+8){start();drawMetricHeading()}
  if(rowH>pageH-150)throw Error('Kennzahl passt nicht auf eine PDF-Seite.');
  pair.forEach((v,i)=>{const x=margin+i*(half+10);pdfFillRect(cmd,x,y-rowH,half,rowH,.968);v.label.forEach((l,j)=>pdfText(cmd,l,x+10,y-13-j*11,9));v.value.forEach((l,j)=>pdfText(cmd,l,x+10,y-13-v.label.length*11-j*14,12,true))});y-=rowH+5;metricIndex+=2;
 }y-=8;
 const sections=p.sections;
 for(const s of sections){
  const total=s.columns.reduce((n,c)=>n+c.width,0),cols=s.columns.map(c=>({...c,width:c.width*tableW/total}));
  const font=cols.length>=10?8.2:9,lineH=font+3.3;const headerLines=cols.map(c=>pdfWrapFull(c.label,c.width-12,font)),hh=Math.max(...headerLines.map(l=>l.length))*lineH+10;
  const drawHeader=()=>{
   pdfText(cmd,s.title,margin,y-11,11,true);y-=19;pdfFillRect(cmd,margin,y-hh,tableW,hh,.91);let x=margin;
   cols.forEach((col,i)=>{headerLines[i].forEach((line,j)=>pdfText(cmd,line,x+5,y-13-j*lineH,font,true));x+=col.width});
   pdfLine(cmd,margin,y-hh,pageW-margin,y-hh,.65,.65);y-=hh;
  };
  if(y-bottom<hh+45)start();drawHeader();
  const rows=s.rows.length?s.rows:[['Keine Einträge vorhanden.']];
  for(const [rowIndex,row] of rows.entries()){
   const lines=cols.map((col,i)=>pdfWrapFull(row[i]??'',col.width-12,font)),totalLines=Math.max(...lines.map(l=>l.length));let offset=0;if(y-bottom<totalLines*lineH+10&&totalLines*lineH+10<pageH-160){start();drawHeader()}
   while(offset<totalLines){
    let fit=Math.floor((y-bottom-10)/lineH);if(fit<1){start();drawHeader();fit=Math.floor((y-bottom-10)/lineH)}if(fit<1)throw Error('PDF-Seitenlayout zu klein.');
    const count=Math.min(fit,totalLines-offset),height=count*lineH+10;let x=margin;if(rowIndex%2===1)pdfFillRect(cmd,margin,y-height,tableW,height,.975);
    cols.forEach((col,i)=>{lines[i].slice(offset,offset+count).forEach((line,j)=>pdfText(cmd,line,col.align==='right'?x+col.width-6:x+6,y-13-j*lineH,font,false,col.align==='right'?'right':'left'));x+=col.width});
    pdfLine(cmd,margin,y-height,pageW-margin,y-height,.87,.4);y-=height;offset+=count;
   }
  }y-=14;
 }
 if(p.signature){if(y-bottom<54)start();const sy=y-27;pdfLine(cmd,margin,sy,margin+190,sy,.35,.7);pdfLine(cmd,pageW-margin-190,sy,pageW-margin,sy,.35,.7);pdfText(cmd,'Datum / Unterschrift Mitarbeiter',margin,sy-13,7.5);pdfText(cmd,'Datum / Bestätigung',pageW-margin-190,sy-13,7.5)}
 finish();return streams;
}

function reportPdfFile(p){
 const blob=pdfBuildDocument(pdfReportPages(p)),period=p.periodLabel.replace(/[^0-9A-Za-zäöüÄÖÜß.-]+/g,'_');
 return new File([blob],`Arbeitszeit_${p.kind==='day'?'Tag':p.kind==='week'?'Woche':p.kind==='month'?'Monat':p.kind==='vacation'?'Urlaub':p.kind==='overall'?'Gesamt':'Jahr'}_${period}.pdf`,{type:'application/pdf'});
}

function createReportPdfFile(type,y,m){
 const model=type==='day'?buildDayReportModel(y):type==='week'?buildWeekReportModel(y):type==='month'?buildMonthReportModel(y,m):type==='year'?buildYearReportModel(y):type==='overall'?buildOverallReportModel():null;
 if(!model)throw Error('Unbekannter Berichtstyp');return reportPdfFile(reportPresentation(model));
}

function createVacationReportPdfFile(y){return reportPdfFile(reportPresentation(buildVacationReportModel(y)))}

async function shareReportPresentation(p){
 if(!p){showToast('Bitte Bericht erneut öffnen.');return}
 try{const file=reportPdfFile(p);
  if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){try{await navigator.share({files:[file]});return}catch(e){if(e?.name==='AbortError')return}}
  downloadBlob(file.name,file);
 }catch(e){showToast(e?.message||'PDF-Erstellung fehlgeschlagen.');if(!$('printPreview').classList.contains('open'))showReportPresentation(p)}
}

function printCurrentReport(){return shareReportPresentation(uiState.printPresentation)}

function shareMobileReportPdf(){return shareReportPresentation(uiState.mobilePresentation||currentMobilePresentation())}
