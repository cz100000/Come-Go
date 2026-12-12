// V5.76 – one presentation model, passive HTML and PDF renderers.
function allTimeResult(){
 const l=ledger(),totals=emptyMetric();for(const m of Object.values(l.metrics))addMetric(totals,m);
 const days=calendarRecords(TRACKING_START_DATE,l.cutoff),countable=days.filter(d=>isCountable(d,l.cutoff));
 return {totals:{...totals,entries:countable.reduce((n,d)=>n+(d.entries||[]).length,0)},days,countable,first:countable[0]?.date||days[0]?.date||'',last:countable.at(-1)?.date||days.at(-1)?.date||'',closing:l.closing};
}

function reportHistoryComparison(d,dr){
 const c=dr.calc,legacyNet=Number(d.excelNetMinutes)||0,legacyTarget=Number(d.excelTargetMinutes)||0,legacyDiff=Number(d.excelDiffMinutes)||0,legacyBalance=Number(d.excelBalanceMinutes)||0;
 return{legacyNet,legacyTarget,legacyDiff,legacyBalance,currentBalance:dr.balance,netDelta:c.net-legacyNet,targetDelta:c.target-legacyTarget,diffDelta:c.diff-legacyDiff,balanceDelta:dr.balance-legacyBalance};
}

function reportPresentation(model){
 const r=model.result,dur=v=>formatDuration(v,{signed:false}),delta=v=>formatDuration(v),dc=formatDayCount,vd=formatVacationDays,date=k=>formatDate(k,{day:'2-digit',month:'2-digit',year:'numeric'});
 const col=(label,width,align='left')=>({label,width,align});
 const section=(title,columns,rows)=>({title,columns,rows:rows.map(row=>row.map(v=>String(v??'')))});
 const note=dr=>[dr.note,dr.absenceNote&&dr.absenceNote!==dr.note?dr.absenceNote:'',dr.reviewLabel].filter(Boolean).join('\n');
 const absence=dr=>dr.day.absence?`${dr.day.absence} (${dr.absenceDuration==='half'?'½ Tag':'ganzer Tag'})`:dr.day.holiday||'–';
 const p={kind:model.kind,title:model.title,subtitle:model.subtitle,periodLabel:model.periodLabel,signature:state.settings.reportSignature!==false,employeeName:state.settings.employeeName||'Arbeitszeitnachweis',createdAt:new Date().toISOString(),metrics:[],sections:[]};
 if(model.kind==='day'){
  p.closingLabel='Zeitkontostand nach diesem Tag';p.closingValue=delta(r.balance);
  p.metrics=[['Tagesstatus',r.status],['Bruttoarbeitszeit',dur(r.calc.gross)],['Nettoarbeitszeit',dur(r.calc.net)],['Sollzeit',dur(r.calc.target)],['Tagesdifferenz',delta(r.calc.diff)],['Erfasste Pause',`${r.calc.enteredPause} Min.`],['Angerechnete Pause',`${r.calc.appliedPause} Min.`],['Abwesenheit',absence(r)],['Herkunft / Änderung',r.day.edited?'Nachträglich geändert':r.day.sourceYear?`Import ${r.day.sourceYear}`:'Lokale Erfassung']];
  p.sections.push(section('Buchungen',[col('Nr.',36,'right'),col('Art',70),col('Tatsächlich',80,'right'),col('Dokumentiert',90,'right'),col('Herkunft',160)],r.entries.map(e=>[e.index+1,e.type==='in'?'Kommen':'Gehen',e.actual||'–',e.logged||'–',e.source])));
  if(note(r))p.sections.push(section('Kommentare und Prüfstatus',[col('Eintrag',480)],[[note(r)]]));
 }else if(model.kind==='month'){
  p.closingLabel='Zeitkonto Monatsende / Stichtag';p.closingValue=delta(r.closingBalance);
  p.metrics=[['Zeitkonto Monatsanfang',delta(r.openingBalance)],['Veränderung im Monat',delta(r.periodDelta)],['Sollzeit',dur(r.targetMinutes)],['Nettozeit',dur(r.workedMinutes)],['Pausenzeit',dur(r.pauseMinutes)],['Urlaub genommen',dc(r.vacationTaken)],['Urlaub geplant',dc(r.vacationPlanned)],['Urlaub gesamt',dc(r.vacationTotal)],['Krankheitstage',dc(r.sickDays)],['Zeitausgleichstage',dc(r.timeOffDays)],['Sonstige Abwesenheiten',dc(r.otherAbsenceDays)],['Unvollständige Tage',String(r.incompleteDays)],['Fehlende Tage',String(r.missingDays)]];
  p.sections.push(section('Tagesübersicht',[col('Datum',63),col('Status / Abwesenheit',120),col('Kommen',60,'right'),col('Gehen',60,'right'),col('Pause (Min.)',55,'right'),col('Netto',51,'right'),col('Soll',48,'right'),col('Diff.',53,'right'),col('Zeitkonto',66,'right'),col('Notiz',156)],r.days.map(dr=>[date(dr.date),[dr.status,absence(dr)==='–'?'':absence(dr)].filter(Boolean).join(' / '),dr.entries.filter(e=>e.type==='in').map(e=>e.logged).join(', ')||'–',dr.entries.filter(e=>e.type==='out').map(e=>e.logged).join(', ')||'–',String(dr.calc.appliedPause),dur(dr.calc.net),dur(dr.calc.target),delta(dr.calc.diff),delta(dr.balance),note(dr)])));
  if(r.plannedVacationDays.length)p.sections.push(section('Geplanter Urlaub nach Stichtag',[col('Datum',100),col('Urlaubstage',80,'right'),col('Kontingent',160),col('Notiz',340)],r.plannedVacationDays.map(d=>[date(d.date),dc(d.units),d.quota,d.note])));
 }else if(model.kind==='year'){
  p.closingLabel='Zeitkonto Jahresende / Stichtag';p.closingValue=delta(r.closingBalance);
  p.metrics=[['Zeitkonto Jahresanfang',delta(r.openingBalance)],['Veränderung im Jahr',delta(r.annualDelta)],['Sollzeit Jahr',dur(r.targetMinutes)],['Nettoarbeitszeit Jahr',dur(r.workedMinutes)],['Pausenzeit',dur(r.pauseMinutes)],['Urlaub genommen',dc(r.vacationTaken)],['Urlaub geplant',dc(r.vacationPlanned)],['Urlaub gesamt',dc(r.vacationUsed)],['Urlaub verbleibend',vd(r.vacationRemaining)],['Krankheitstage',dc(r.sickDays)],['Zeitausgleichstage',dc(r.timeOffDays)],['Sonstige Abwesenheiten',dc(r.otherAbsenceDays)],['Unvollständige Tage',String(r.incompleteDays)],['Fehlende Tage',String(r.missingDays)]];
  p.sections.push(section('Monatsübersicht',[col('Monat',80),col('Anfang',63,'right'),col('Soll',61,'right'),col('Netto',61,'right'),col('Pause',54,'right'),col('Diff.',60,'right'),col('Ende',65,'right'),col('U genommen',65,'right'),col('U geplant',63,'right'),col('Krank',53,'right'),col('Zeitausgleich',63,'right'),col('Sonstige',57,'right')],r.months.map(m=>[new Intl.DateTimeFormat('de-DE',{month:'long'}).format(new Date(r.year,m.month,1)),delta(m.openingBalance),dur(m.targetMinutes),dur(m.workedMinutes),dur(m.pauseMinutes),delta(m.periodDelta),delta(m.closingBalance),dc(m.vacationTaken),dc(m.vacationPlanned),dc(m.sickDays),dc(m.timeOffDays),dc(m.otherAbsenceDays)])));
 }else if(model.kind==='vacation'){
  p.closingLabel='Gesamt verbleibend';p.closingValue=vd(r.totalRemaining);
  p.metrics=[['Jahresanspruch',vd(r.ent.days)],[`Übertrag ${r.year-1}`,vd(r.ent.carryover)],['Verfügbar',vd(r.total)],['Übertrag verbraucht',vd(r.carryUsed)],['Übertrag verbleibend',vd(r.carryRemaining)],['Genommen',vd(r.taken)],['Geplant',vd(r.planned)],['Verbleibend',vd(r.totalRemaining)]];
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
 uiState.printPresentation=p;reportShell(p.title,p.subtitle,reportMetricHtml(p),p.sections.map(reportTableHtml).join(''),p.kind==='vacation'?'year':p.kind);
}

function dayReport(k){showReportPresentation(reportPresentation(buildDayReportModel(k)))}

function monthReport(y,m){showReportPresentation(reportPresentation(buildMonthReportModel(y,m)))}

function yearReport(y){showReportPresentation(reportPresentation(buildYearReportModel(y)))}

function vacationReport(y){showReportPresentation(reportPresentation(buildVacationReportModel(y)))}

function currentMobilePresentation(){
 const y=uiState.mobileReportYear,m=uiState.mobileReportMonth,t=uiState.mobileReportType;
 return reportPresentation(t==='month'?buildMonthReportModel(y,m):t==='vacation'?buildVacationReportModel(y):buildYearReportModel(y));
}

function renderMobileReport(){
 const p=currentMobilePresentation(),month=p.kind==='month',y=uiState.mobileReportYear,m=uiState.mobileReportMonth,now=new Date();
 uiState.mobilePresentation=p;
 $('mobileReportTitle').textContent=month?'Monatsbericht':p.kind==='vacation'?'Urlaubsbericht':'Jahresbericht';
 $('mobileReportPeriod').textContent=month?new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(new Date(y,m,1)):String(y);
 $('mobileReportPrev').disabled=month?`${y}-${pad(m+1)}`<=TRACKING_START_DATE.slice(0,7):y<=earliestYear();
 $('mobileReportNext').disabled=month?y===now.getFullYear()&&m===now.getMonth():y>=now.getFullYear();
 $('mobileReportContent').innerHTML=reportMetricHtml(p,true)+p.sections.map(reportTableHtml).join('');
}

function printMobileReport(){showReportPresentation(uiState.mobilePresentation||currentMobilePresentation())}

function pdfWrapFull(value,width,size){
 const lines=[];for(const paragraph of String(value??'').replace(/\r\n?/g,'\n').replace(/\t/g,' ').split('\n')){
  if(!paragraph){lines.push('');continue}
  let rest=paragraph;
  while(rest){let n=0,lastSpace=-1;for(const ch of rest){if(n&&pdfTextWidth(rest.slice(0,n+ch.length),size)*1.13>width)break;n+=ch.length;if(/\s/.test(ch))lastSpace=n}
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
 const portrait=p.kind==='day',pageW=portrait?595.28:841.89,pageH=portrait?841.89:595.28,margin=30,tableW=pageW-2*margin,bottom=44,streams=[];
 const created=new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short'}).format(new Date(p.createdAt));
 let cmd,y,page=0;
 function finish(){if(cmd)streams.push({content:cmd.join('\n'),width:pageW,height:pageH})}
 function start(){
  finish();cmd=[];page++;y=pageH-34;
  for(const line of pdfWrapFull(p.employeeName,tableW-120,14)){pdfText(cmd,line,margin,y,14,true);y-=17}
  pdfText(cmd,`Erstellt: ${created}`,pageW-margin,pageH-34,8,false,'right');pdfText(cmd,`Seite ${page}`,pageW-margin,pageH-47,8,false,'right');
  y=Math.min(y,pageH-55);for(const line of pdfWrapFull(p.title,tableW,12)){pdfText(cmd,line,margin,y,12,true);y-=15}
  for(const line of pdfWrapFull(p.subtitle,tableW,8.5)){pdfText(cmd,line,margin,y,8.5);y-=12}
  pdfLine(cmd,margin,y,pageW-margin,y,.25,1.1);y-=12;pdfText(cmd,`App-Version ${APP_VERSION} · Seite ${page} · ${created}`,margin,18,7);
 }
 start();pdfFillRect(cmd,margin,y-42,tableW,42,.965);
 pdfWrapFull(p.closingLabel,tableW-150,9).forEach((v,i)=>pdfText(cmd,v,margin+10,y-15-i*11,9));pdfText(cmd,p.closingValue,pageW-margin-10,y-27,19,true,'right');y-=55;
 const sections=[{title:'Kennzahlen',columns:[{label:'Kennzahl',width:tableW*.59},{label:'Wert',width:tableW*.41,align:'right'}],rows:p.metrics},...p.sections];
 for(const s of sections){
  const total=s.columns.reduce((n,c)=>n+c.width,0),cols=s.columns.map(c=>({...c,width:c.width*tableW/total}));
  const headerLines=cols.map(c=>pdfWrapFull(c.label,c.width-12,7.5)),hh=Math.max(...headerLines.map(l=>l.length))*10+8;
  const drawHeader=()=>{
   pdfText(cmd,s.title,margin,y-10,10,true);y-=17;pdfFillRect(cmd,margin,y-hh,tableW,hh,.91);let x=margin;
   cols.forEach((col,i)=>{headerLines[i].forEach((line,j)=>pdfText(cmd,line,x+5,y-12-j*10,7.5,true));pdfLine(cmd,x,y,x,y-hh,.75,.45);x+=col.width});
   pdfLine(cmd,x,y,x,y-hh,.75,.45);pdfLine(cmd,margin,y-hh,pageW-margin,y-hh,.65,.6);y-=hh;
  };
  if(y-bottom<hh+45)start();drawHeader();
  const rows=s.rows.length?s.rows:[['Keine Einträge vorhanden.']];
  for(const row of rows){
   const lines=cols.map((col,i)=>pdfWrapFull(row[i]??'',col.width-12,7.2)),totalLines=Math.max(...lines.map(l=>l.length));let offset=0;
   while(offset<totalLines){
    let fit=Math.floor((y-bottom-8)/10);if(fit<1){start();drawHeader();fit=Math.floor((y-bottom-8)/10)}if(fit<1)throw Error('PDF-Seitenlayout zu klein.');
    const count=Math.min(fit,totalLines-offset),height=count*10+8;let x=margin;
    cols.forEach((col,i)=>{lines[i].slice(offset,offset+count).forEach((line,j)=>pdfText(cmd,line,col.align==='right'?x+col.width-6:x+6,y-12-j*10,7.2,false,col.align==='right'?'right':'left'));pdfLine(cmd,x,y,x,y-height,.86,.35);x+=col.width});
    pdfLine(cmd,x,y,x,y-height,.86,.35);pdfLine(cmd,margin,y-height,pageW-margin,y-height,.86,.35);y-=height;offset+=count;
   }
  }y-=14;
 }
 if(p.signature){if(y-bottom<54)start();const sy=y-27;pdfLine(cmd,margin,sy,margin+190,sy,.35,.7);pdfLine(cmd,pageW-margin-190,sy,pageW-margin,sy,.35,.7);pdfText(cmd,'Datum / Unterschrift Mitarbeiter',margin,sy-13,7.5);pdfText(cmd,'Datum / Bestätigung',pageW-margin-190,sy-13,7.5)}
 finish();return streams;
}

function reportPdfFile(p){
 const blob=pdfBuildDocument(pdfReportPages(p)),period=p.periodLabel.replace(/[^0-9A-Za-zäöüÄÖÜß.-]+/g,'_');
 return new File([blob],`Arbeitszeit_${p.kind==='day'?'Tag':p.kind==='month'?'Monat':p.kind==='vacation'?'Urlaub':'Jahr'}_${period}.pdf`,{type:'application/pdf'});
}

function createReportPdfFile(type,y,m){
 const model=type==='day'?buildDayReportModel(y):type==='month'?buildMonthReportModel(y,m):type==='year'?buildYearReportModel(y):null;
 if(!model)throw Error('Unbekannter Berichtstyp');return reportPdfFile(reportPresentation(model));
}

function createVacationReportPdfFile(y){return reportPdfFile(reportPresentation(buildVacationReportModel(y)))}

async function shareReportPresentation(p){
 if(!p){showToast('Bitte Bericht erneut öffnen.');return}
 try{const file=reportPdfFile(p);
  if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){try{await navigator.share({files:[file]});return}catch(e){if(e?.name==='AbortError')return}}
  downloadBlob(file.name,file);
 }catch(e){showToast(e?.message||'PDF-Erstellung fehlgeschlagen.')}
}

function printCurrentReport(){return shareReportPresentation(uiState.printPresentation)}

function shareMobileReportPdf(){return shareReportPresentation(uiState.mobilePresentation||currentMobilePresentation())}
