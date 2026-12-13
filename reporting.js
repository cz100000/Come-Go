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
function currentMobilePresentation(){
 const y=uiState.mobileReportYear,m=uiState.mobileReportMonth,t=uiState.mobileReportType,k=uiState.mobileReportDate;
 return reportPresentation(t==='day'?buildDayReportModel(k):t==='week'?buildWeekReportModel(k,uiState.mobileWeekMonth||null):t==='month'?buildMonthReportModel(y,m):t==='vacation'?buildVacationReportModel(y):t==='overall'?buildOverallReportModel():buildYearReportModel(y));
}
/* V5.92: A4 preview and file share use the identical paginated drawing commands. */
function mobileReportHtml(pages){
 return pages.map((page,i)=>'<div class="pdf-page92" aria-label="Seite '+(i+1)+' von '+pages.length+'"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+page.width+' '+page.height+'" role="img" aria-label="Seite '+(i+1)+'" style="aspect-ratio:'+page.width+'/'+page.height+'"><rect width="100%" height="100%" fill="white"/>'+page.preview+'</svg></div>').join('');
}
function clearPdfPreview92(){
 uiState.mobilePdf92=null;uiState.mobilePages92=null;
 $('mobileReportContent').replaceChildren();$('mobileReportContent').style.width='';
 $('pdfZoom92').value='100';$('pdfPageStyle92').textContent='';
}
function renderMobileReport(){
 clearPdfPreview92();
 const p=currentMobilePresentation();uiState.mobilePresentation=p;
 $('mobileReportTitle').textContent=p.title;
 $('mobileReportPeriod').textContent=p.subtitle;
 $('mobileReportPrev').disabled=true;$('mobileReportNext').disabled=true;
 $('pdfPreviewStatus92').textContent='';$('pdfZoom92').disabled=true;
 try{
  const pages=pdfReportPages(p,true);
  uiState.mobilePages92=pages;uiState.mobilePdf92=reportPdfFile(p,pages);
  $('mobileReportContent').innerHTML=mobileReportHtml(pages);
  $('pdfPreviewStatus92').textContent=pages.length+' '+(pages.length===1?'Seite':'Seiten')+' · DIN A4 · '+(pages[0].width<pages[0].height?'Hochformat':'Querformat');
  $('pdfZoom92').disabled=false;
 }catch(e){
  $('mobileReportContent').innerHTML='<div class="pdf-error92" role="alert">'+esc(e?.message||'PDF-Vorschau konnte nicht erstellt werden.')+'</div>';
  $('pdfPreviewStatus92').textContent='PDF nicht verfügbar · Browser-Druck als Alternative';
 }
}
function zoomPdf92(value){
 $('mobileReportContent').style.width=Number(value)+'%';
 $('pdfZoom92').setAttribute('aria-valuetext',value+' Prozent');
}
async function sharePdf92(file){
 if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){
  try{await navigator.share({files:[file]});return true}catch(e){if(e?.name==='AbortError')return true}
 }
 return false;
}
async function printMobileReport(){
 const p=uiState.mobilePresentation,pages=uiState.mobilePages92,file=uiState.mobilePdf92;
 if(!p)return;
 if(!pages||!file){closeMobileReport();showReportPresentation(p);window.print();return}
 // iOS uses the system PDF share sheet, which includes the native print action.
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 if(ios&&await sharePdf92(file))return;
 const portrait=pages[0].width<pages[0].height,report=$('printReport');
 report.className='print-report pdf-print92';
 report.innerHTML=mobileReportHtml(pages);
 $('pdfPageStyle92').textContent='@media print{@page{size:A4 '+(portrait?'portrait':'landscape')+';margin:0}}';
 document.body.classList.add('pdf-printing92');
 try{window.print()}finally{document.body.classList.remove('pdf-printing92')}
}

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

function pdfReportPages(p,preview=false){
 pdfAssertSupported(p);
 const portrait=p.kind==='day'||p.kind==='shadow',pageW=portrait?595.28:841.89,pageH=portrait?841.89:595.28,margin=34,tableW=pageW-2*margin,bottom=48,streams=[];
 const created=new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short'}).format(new Date(p.createdAt));
 let cmd,svg,y,page=0;
 const grayColor=g=>'rgb('+[0,1,2].map(()=>Math.round(g*255)).join(',')+')';
 function drawText(c,value,x,y,size=9,bold=false,align='left'){
  pdfText(c,value,x,y,size,bold,align);
  if(!preview)return;
  const t=String(value??'').replace(/[\r\n\t]+/g,' '),w=pdfTextWidth(t,size,bold),tx=align==='right'?x-w:align==='center'?x-w/2:x;
  if(t)svg.push('<text x="'+tx.toFixed(2)+'" y="'+(pageH-y).toFixed(2)+'" font-family="Helvetica,Arial,sans-serif" font-size="'+size+'" font-weight="'+(bold?'700':'400')+'" fill="#000" xml:space="preserve"'+(w>0?' textLength="'+w.toFixed(2)+'" lengthAdjust="spacingAndGlyphs"':'')+'>'+esc(t)+'</text>');
 }
 function drawLine(c,x1,y1,x2,y2,gray=.78,width=.6){
  pdfLine(c,x1,y1,x2,y2,gray,width);
  if(preview)svg.push('<line x1="'+x1+'" y1="'+(pageH-y1)+'" x2="'+x2+'" y2="'+(pageH-y2)+'" stroke="'+grayColor(gray)+'" stroke-width="'+width+'"/>');
 }
 function drawRect(c,x,y,w,h,gray=.94){
  pdfFillRect(c,x,y,w,h,gray);
  if(preview)svg.push('<rect x="'+x+'" y="'+(pageH-y-h)+'" width="'+w+'" height="'+h+'" fill="'+grayColor(gray)+'"/>');
 }
 function finish(){if(cmd)streams.push({content:cmd.join('\n'),width:pageW,height:pageH,...(preview?{preview:svg.join('')}:{})})}
 function start(){
  finish();cmd=[];svg=[];page++;y=pageH-34;
  for(const line of pdfWrapFull(p.employeeName,tableW-120,14)){drawText(cmd,line,margin,y,14,true);y-=17}
  drawText(cmd,`Erstellt: ${created}`,pageW-margin,pageH-34,8,false,'right');drawText(cmd,`Seite ${page}`,pageW-margin,pageH-47,8,false,'right');
  y=Math.min(y,pageH-55);for(const line of pdfWrapFull(p.title,tableW,12)){drawText(cmd,line,margin,y,12,true);y-=15}
  for(const line of pdfWrapFull(p.subtitle,tableW,8.5)){drawText(cmd,line,margin,y,8.5);y-=12}
  drawLine(cmd,margin,y,pageW-margin,y,.35,1.25);y-=16;drawLine(cmd,margin,32,pageW-margin,32,.85,.5);drawText(cmd,`App-Version ${APP_VERSION} · Seite ${page} · ${created}`,margin,20,8);
 }
 start();
 const heroLines=pdfWrapFull(p.closingLabel,tableW-160,10),heroH=Math.max(48,heroLines.length*13+22);if(y-bottom<heroH+15)start();
 drawRect(cmd,margin,y-heroH,tableW,heroH,.945);drawRect(cmd,margin,y-heroH,3,heroH,.32);
 heroLines.forEach((v,i)=>drawText(cmd,v,margin+13,y-17-i*13,10));drawText(cmd,p.closingValue,pageW-margin-12,y-30,22,true,'right');y-=heroH+13;
 const half=(tableW-10)/2;let metricIndex=0;
 const drawMetricHeading=()=>{drawText(cmd,'Kennzahlen',margin,y-12,11,true);y-=19};drawMetricHeading();
 while(metricIndex<p.metrics.length){
  const pair=p.metrics.slice(metricIndex,metricIndex+2).map(([label,value])=>({label:pdfWrapFull(label,half-20,9),value:pdfWrapFull(value,half-20,12)}));
  const rowH=Math.max(...pair.map(v=>v.label.length*11+v.value.length*14+15));
  if(y-bottom<rowH+8){start();drawMetricHeading()}
  if(rowH>pageH-150)throw Error('Kennzahl passt nicht auf eine PDF-Seite.');
  pair.forEach((v,i)=>{const x=margin+i*(half+10);drawRect(cmd,x,y-rowH,half,rowH,.968);v.label.forEach((l,j)=>drawText(cmd,l,x+10,y-13-j*11,9));v.value.forEach((l,j)=>drawText(cmd,l,x+10,y-13-v.label.length*11-j*14,12,true))});y-=rowH+5;metricIndex+=2;
 }y-=8;
 const sections=p.sections;
 for(const s of sections){
  const total=s.columns.reduce((n,c)=>n+c.width,0),cols=s.columns.map(c=>({...c,width:c.width*tableW/total}));
  const font=cols.length>=10?8.2:9,lineH=font+3.3;const headerLines=cols.map(c=>pdfWrapFull(c.label,c.width-12,font)),hh=Math.max(...headerLines.map(l=>l.length))*lineH+10;
  const drawHeader=()=>{
   drawText(cmd,s.title,margin,y-11,11,true);y-=19;drawRect(cmd,margin,y-hh,tableW,hh,.91);let x=margin;
   cols.forEach((col,i)=>{headerLines[i].forEach((line,j)=>drawText(cmd,line,x+5,y-13-j*lineH,font,true));x+=col.width});
   drawLine(cmd,margin,y-hh,pageW-margin,y-hh,.65,.65);y-=hh;
  };
  if(y-bottom<hh+45)start();drawHeader();
  const rows=s.rows.length?s.rows:[['Keine Einträge vorhanden.']];
  for(const [rowIndex,row] of rows.entries()){
   const lines=cols.map((col,i)=>pdfWrapFull(row[i]??'',col.width-12,font)),totalLines=Math.max(...lines.map(l=>l.length));let offset=0;if(y-bottom<totalLines*lineH+10&&totalLines*lineH+10<pageH-160){start();drawHeader()}
   while(offset<totalLines){
    let fit=Math.floor((y-bottom-10)/lineH);if(fit<1){start();drawHeader();fit=Math.floor((y-bottom-10)/lineH)}if(fit<1)throw Error('PDF-Seitenlayout zu klein.');
    const count=Math.min(fit,totalLines-offset),height=count*lineH+10;let x=margin;if(rowIndex%2===1)drawRect(cmd,margin,y-height,tableW,height,.975);
    cols.forEach((col,i)=>{lines[i].slice(offset,offset+count).forEach((line,j)=>drawText(cmd,line,col.align==='right'?x+col.width-6:x+6,y-13-j*lineH,font,false,col.align==='right'?'right':'left'));x+=col.width});
    drawLine(cmd,margin,y-height,pageW-margin,y-height,.87,.4);y-=height;offset+=count;
   }
  }y-=14;
 }
 if(p.signature){if(y-bottom<54)start();const sy=y-27;drawLine(cmd,margin,sy,margin+190,sy,.35,.7);drawLine(cmd,pageW-margin-190,sy,pageW-margin,sy,.35,.7);drawText(cmd,'Datum / Unterschrift Mitarbeiter',margin,sy-13,7.5);drawText(cmd,'Datum / Bestätigung',pageW-margin-190,sy-13,7.5)}
 finish();return streams;
}

function reportPdfFile(p,pages=null){
 const blob=pdfBuildDocument(pages||pdfReportPages(p)),period=p.periodLabel.replace(/[^0-9A-Za-zäöüÄÖÜß.-]+/g,'_');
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

async function shareMobileReportPdf(){const file=uiState.mobilePdf92;if(!file){const p=uiState.mobilePresentation;closeMobileReport();if(p)showReportPresentation(p);return}if(!await sharePdf92(file))downloadBlob(file.name,file)}
