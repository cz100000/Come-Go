const STORAGE_KEY='arbeitszeit-pwa-v1';
const STORAGE_BACKUP_KEY=STORAGE_KEY+'-backup';
const STORAGE_BACKUP_KEYS=[1,2,3].map(n=>`${STORAGE_KEY}-backup-${n}`);
const STORAGE_CORRUPT_KEY=STORAGE_KEY+'-corrupt';
const BACKUP_FORMAT='arbeitszeit-pwa-backup';
const TRACKING_START_DATE='2022-11-01';
const APP_VERSION='5.91';
const BASE_TARGET_MINUTES=468;
const CURRENT_SCHEMA=14;
const IMPORT_DATA_VERSION=5;
const CALCULATION_VERSION=3;
const HOLIDAY_REGIONS=Object.freeze({BW:'Baden-Württemberg',BY:'Bayern',BE:'Berlin',BB:'Brandenburg',HB:'Bremen',HH:'Hamburg',HE:'Hessen',MV:'Mecklenburg-Vorpommern',NI:'Niedersachsen',NW:'Nordrhein-Westfalen',RP:'Rheinland-Pfalz',SL:'Saarland',SN:'Sachsen',ST:'Sachsen-Anhalt',SH:'Schleswig-Holstein',TH:'Thüringen'});
const VERIFIED_CURRENT_DAYS=Object.freeze({"2026-08-04":{"date":"2026-08-04","entries":[{"type":"in","actual":"11:40","logged":"11:40","source":"manual","createdAt":"2026-08-04T15:53:17.154Z","edited":true},{"type":"out","actual":"17:50","logged":"17:50","source":"manual","edited":true,"createdAt":"2026-08-04T16:04:06.868Z"}],"pauseMinutes":0,"absence":null,"absenceCode":null,"note":"","holiday":null,"sourceYear":2026,"archived":false,"excelNetMinutes":0,"excelTargetMinutes":480,"excelDiffMinutes":-480,"excelBalanceMinutes":7311,"excelIncludedInSummary":true,"importDataVersion":4,"absenceNote":"","capturedAfterImport":true,"modifiedAt":"2026-08-04T16:04:10.894Z","edited":true}});
const MIXED_IMPORT_VACATION_DATES=new Set(['2025-03-18','2025-03-19','2025-03-20','2025-03-21','2025-04-22','2025-04-23','2025-04-24','2025-04-25']);
const CONFIRMED_TIME_OFF_DATES=new Set(['2023-09-18','2024-01-25','2024-01-26']);
let storageNotice='';
let storageWriteFailed=false;
let lastSavedFingerprint=null;
let calculationCache=null;
let calculationRevision=0;
let state=loadState();

const uiState={
  currentView:'week',
  cursorDate:parseDateKey(todayKey()),
  monthDrill:null,
  absenceEditorContext:null,
  confettiTimer:null,
  quickContextDate:todayKey(),
  quickAbsenceCode:'vacation',
  commentEditorContext:null,
  pendingShareFiles:null,
  fallbackShareCompleted:{json:false,excel:false},
  pendingUndo:null,
  bookingAudio:null,
  bookingSoundStatus:'',
  singleEntryDate:null,
  singleEntryIndex:-1,
  chartMode:(()=>{try{const m=sessionStorage.getItem('arbeitszeit-chart-mode');return ['month','year','history'].includes(m)?m:'month'}catch(_e){return'month'}})(),
  chartSelection:null,
  absenceToUserAdjusted:false,
  mobileReportType:null,
  mobileReportYear:new Date().getFullYear(),
  mobileReportMonth:new Date().getMonth(),
  printReturnScreen:'reports',
  vacationChartSelection:{year:new Date().getFullYear(),month:null},
  dayCardDraft:null,
  dayCardOriginal:null,
  dayCardCurrent:{view:'overview',params:{}},
  dayCardStack:[],
  dayCardFormBaseline:'',
  dayCardConfirmState:null,
  dayCardRestoreForm:null,
  settingsCardView:null,
  settingsCardBaseline:'',
  settingsCardConfirmState:null,
  settingsCardRestoreForm:null,
  pendingRestoreResult:null,
  dayCockpit:{inlineIndex:null,panel:null}
};
const modalFocusOrigins=new Map();
const modalBaselines=new Map();
const guardedModalIds=new Set(['dayModal','entryModal','quickAbsenceModal','absenceModal']);
const $=id=>document.getElementById(id);
const SVG={
in:`<svg class="icon" viewBox="0 0 32 32"><path d="M11 5.5h12v21H11"/><path d="M4.5 16h16M15.5 10.5 21 16l-5.5 5.5"/></svg>`,
out:`<svg class="icon" viewBox="0 0 32 32"><path class="door" d="M9 5.5h10v21H9"/><path d="M13 16h14M21.5 10.5 27 16l-5.5 5.5"/></svg>`,
check:`<svg class="icon" viewBox="0 0 24 24"><path d="m6 12 4 4 8-9"/></svg>`,
edit:`<svg class="icon" viewBox="0 0 24 24"><path d="M4 20h4l11-11-4-4L4 16zM13.5 6.5l4 4"/></svg>`,
pause:`<svg class="icon" viewBox="0 0 24 24"><path d="M5 7h11v6a5.5 5.5 0 0 1-11 0zM16 9h2.2a2.8 2.8 0 0 1 0 5.6H16M4 20h14"/></svg>`,
note:`<svg class="icon" viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-8 8H7l-4 2 1.4-4.2A8 8 0 1 1 21 12Z"/></svg>`
};
function todayKey(){return dateKey(new Date())}
function dateKey(d){return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`}
function parseDateKey(k){const [y,m,d]=String(k||todayKey()).split('-').map(Number);return new Date(y,m-1,d,12)}
function pad(n){return String(n).padStart(2,'0')}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function hm(d=new Date()){return `${pad(d.getHours())}:${pad(d.getMinutes())}`}
function minutes(t){if(!t)return 0;const [h,m]=String(t).split(':').map(Number);return (Number(h)||0)*60+(Number(m)||0)}
function clockFromMinutes(v){v=((Math.round(v)%1440)+1440)%1440;return `${pad(Math.floor(v/60))}:${pad(v%60)}`}
function roundLogged(t,type){const m=minutes(t);return clockFromMinutes(type==='in'?Math.ceil(m/5)*5:Math.floor(m/5)*5)}
function formatDuration(v,{signed=true}={}){v=Math.round(Number(v)||0);const sign=signed?(v<0?'-':v>0?'+':''):'';v=Math.abs(v);return `${sign}${pad(Math.floor(v/60))}:${pad(v%60)}`}
function parseSignedTime(v){const m=String(v||'').trim().replace(',',':').match(/^([+-])?(\d{1,4})(?::([0-5]\d))?$/);if(!m)return null;const n=Number(m[2])*60+Number(m[3]||0);return m[1]==='-'?-n:n}
function formatDate(k,opts={weekday:'long',day:'2-digit',month:'long',year:'numeric'}){return new Intl.DateTimeFormat('de-DE',opts).format(parseDateKey(k))}
function normalizeNoteText(value){return String(value??'').replace(/\s+/g,' ').trim()}
function notePreview(value,max=96){const text=normalizeNoteText(value);return text.length>max?`${text.slice(0,Math.max(1,max-1)).trimEnd()}…`:text}
function hasMeaningfulData(d){return !!(d&&((d.entries&&d.entries.length)||(Number(d.pauseMinutes)||0)||d.absence||d.note||d.edited||d.capturedAfterImport))}
function clone(v){return JSON.parse(JSON.stringify(v))}
function isProtectedLocalDay(d){
if(!d)return false;
if(normalizeNoteText(d.note))return true;
if(d.edited||d.capturedAfterImport||d.modifiedAt||d.importCleared)return true;
if(!d.sourceYear&&hasMeaningfulData(d))return true;
return (d.entries||[]).some(e=>e&&(['capture','manual'].includes(e.source)||e.edited));
}

function normalizeTargetRules(raw){
const map=new Map();for(const rule of Array.isArray(raw)?raw:[]){const from=String(rule?.from||''),value=Number(rule?.minutes);if(isDateKey(from)&&from>=TRACKING_START_DATE&&Number.isFinite(value)&&value>0&&value<=1440)map.set(from,{from,minutes:Math.round(value)})}
map.set(TRACKING_START_DATE,{from:TRACKING_START_DATE,minutes:BASE_TARGET_MINUTES});return[...map.values()].sort((a,b)=>a.from.localeCompare(b.from))
}
function normalizeHolidayRegionRules(raw){
const map=new Map();for(const rule of Array.isArray(raw)?raw:[]){const from=String(rule?.from||''),region=String(rule?.region||'').toUpperCase();if(isDateKey(from)&&from>=TRACKING_START_DATE&&HOLIDAY_REGIONS[region])map.set(from,{from,region})}
if(!map.has(TRACKING_START_DATE))map.set(TRACKING_START_DATE,{from:TRACKING_START_DATE,region:'HE'});return[...map.values()].sort((a,b)=>a.from.localeCompare(b.from))
}
function effectiveRule(rules,date){let picked=null;for(const rule of rules||[]){if(rule.from<=date)picked=rule;else break}return picked}
function targetMinutesFromSettings(date,settings){return Number(effectiveRule(normalizeTargetRules(settings?.targetRules),date)?.minutes)||BASE_TARGET_MINUTES}
function holidayRegionFromSettings(date,settings){return effectiveRule(normalizeHolidayRegionRules(settings?.holidayRegionRules),date)?.region||'HE'}
function upsertEffectiveRule(rules,rule,key){const map=new Map((rules||[]).map(item=>[item.from,item]));map.set(rule.from,rule);return[...map.values()].sort((a,b)=>a.from.localeCompare(b.from))}
function localStateFingerprint(raw){try{const parsed=typeof raw==='string'?JSON.parse(raw):clone(raw);delete parsed.savedAt;return JSON.stringify(parsed)}catch(_e){return null}}
function rotateLocalBackups(previous){if(!previous)return;const chain=[previous,...STORAGE_BACKUP_KEYS.slice(0,-1).map(key=>localStorage.getItem(key)).filter(Boolean)];for(let i=0;i<STORAGE_BACKUP_KEYS.length;i++){const value=chain[i];if(value)localStorage.setItem(STORAGE_BACKUP_KEYS[i],value);else localStorage.removeItem(STORAGE_BACKUP_KEYS[i])}localStorage.setItem(STORAGE_BACKUP_KEY,previous)}
function oneTimeMigrations(){return [
{flag:'vacationEntitlementsV552Applied',run(migrated,s){for(const [year,days] of Object.entries({'2022':5.5,'2023':30,'2024':30,'2025':30,'2026':30})){const current=s.vacationEntitlements[year]||{};s.vacationEntitlements[year]={days,carryover:Math.max(0,Number(current.carryover)||0)}}}},
{flag:'vacationDataV554Applied',run(migrated,s){
  for(const key of ['2025-03-22','2025-04-26','2025-08-23','2025-10-04','2025-10-11','2025-12-27']){const d=migrated.days[key];if(d&&dayAbsenceCode(d)==='vacation'){clearAbsenceFields(d);d.absence=null;d.absenceCode=null;d.absenceNote='';d.dataCorrection='V5.54: Urlaub am Wochenende entfernt.'}}
  s.vacationEntitlements['2026']={days:30,carryover:16.5};
  for(const key of ['2026-01-07','2026-01-08','2026-01-09','2026-01-12','2026-01-13','2026-01-14','2026-01-15','2026-01-16','2026-01-19','2026-01-20','2026-01-21','2026-01-22','2026-01-23','2026-01-26','2026-01-27','2026-01-28']){const d=migrated.days[key]||(migrated.days[key]={date:key,entries:[],pauseMinutes:0,note:'',holiday:null,sourceYear:2026,archived:false});if(!(d.entries||[]).length&&!d.holiday){d.absence='Urlaub';d.absenceCode='vacation';d.absenceDuration='full';d.absenceNote=d.absenceNote||'';d.vacationQuotaSource='carryover-2025'}}
  for(const key of ['2026-01-29','2026-01-30','2026-03-09','2026-03-10','2026-05-12','2026-06-05','2026-07-17','2026-08-06','2026-08-07','2026-12-14','2026-12-15','2026-12-23','2026-12-30']){const d=migrated.days[key]||(migrated.days[key]={date:key,entries:[],pauseMinutes:0,note:'',holiday:null,sourceYear:2026,archived:false});if(!(d.entries||[]).length&&!d.holiday&&(!d.absence||dayAbsenceCode(d)==='vacation')){d.absence='Urlaub';d.absenceCode='vacation';d.absenceDuration='full';d.absenceNote=d.absenceNote||'';d.vacationQuotaSource='annual-2026'}}
}},
{flag:'workdayVacationReconciliationV572Applied',run(migrated,s){
  s.vacationEntitlements={...(s.vacationEntitlements||{}),'2022':{days:5.5,carryover:0},'2023':{days:30,carryover:4.5},'2024':{days:30,carryover:3},'2025':{days:30,carryover:3},'2026':{days:30,carryover:16.5}};
  for(const key of ['2023-03-20','2023-03-21','2023-03-22','2023-03-23','2023-03-24']){const d=migrated.days[key];if(d&&dayAbsenceCode(d)==='vacation')d.vacationQuotaSource='carryover-2022'}
  for(const key of ['2024-03-18','2024-03-19','2024-03-20']){const d=migrated.days[key];if(d&&dayAbsenceCode(d)==='vacation')d.vacationQuotaSource='carryover-2023'}
  for(const key of ['2024-03-21','2024-03-22']){const d=migrated.days[key];if(d&&dayAbsenceCode(d)==='vacation')d.vacationQuotaSource='annual-2024'}
  {
    const d=migrated.days['2023-07-24']||(migrated.days['2023-07-24']={date:'2023-07-24',entries:[],pauseMinutes:0,note:'',holiday:null,sourceYear:2023,archived:true});
    if(!d.legacyWorkdayReconciliation)d.legacyWorkdayReconciliation={entries:clone(d.entries||[]),pauseMinutes:Number(d.pauseMinutes)||0,note:d.note||'',absence:d.absence||null,absenceCode:d.absenceCode||null};
    d.entries=[];d.pauseMinutes=0;d.note='';d.absence='Urlaub';d.absenceCode='vacation';d.absenceDuration='full';d.absenceNote='';d.vacationQuotaSource='annual-2023';d.dataCorrection='V5.72: Workday-Abgleich – 24.07.2023 als ganztägiger Urlaub bestätigt; vorherige Arbeitsbuchungen nur als Historie erhalten.';
    delete d.absenceGroupId;delete d.absenceCreatedAt;delete d.absenceUpdatedAt;delete d.workdayIssueReview;delete d.importCleared;
  }
  {
    const d=migrated.days['2024-09-30']||(migrated.days['2024-09-30']={date:'2024-09-30',entries:[],pauseMinutes:0,note:'',holiday:null,sourceYear:2024,archived:true});
    d.entries=[];d.pauseMinutes=0;d.absence='Urlaub';d.absenceCode='vacation';d.absenceDuration='full';d.absenceNote='';d.vacationQuotaSource='annual-2024';d.dataCorrection='V5.72: Workday-Abgleich – 30.09.2024 als ganztägiger Urlaub bestätigt; vorher als Zeitausgleich/Gleittag geführt.';
    delete d.absenceGroupId;delete d.absenceCreatedAt;delete d.absenceUpdatedAt;delete d.workdayIssueReview;
  }
}}
]; }
function applyOneTimeMigrations(migrated,s){for(const migration of oneTimeMigrations()){if(s[migration.flag]===true)continue;migration.run(migrated,s);s[migration.flag]=true}}

function createMigratedState(raw){
const migrated=raw&&typeof raw==='object'?raw:{days:{},settings:clone(typeof IMPORTED_SETTINGS==='object'?IMPORTED_SETTINGS:{})};
migrated.days=migrated.days&&typeof migrated.days==='object'?migrated.days:{};
migrated.settings={...(typeof IMPORTED_SETTINGS==='object'?clone(IMPORTED_SETTINGS):{}),...(migrated.settings&&typeof migrated.settings==='object'?migrated.settings:{})};
return migrated;
}
function mergeImportedBaseline(migrated){
for(const original of IMPORTED){const existing=migrated.days[original.date];if(!existing||!isProtectedLocalDay(existing))migrated.days[original.date]=clone(original)}
const verifiedMarch24=IMPORTED_BY_DATE['2026-03-24'];if(verifiedMarch24){const current=migrated.days['2026-03-24'];const hasVerifiedPair=Array.isArray(current?.entries)&&current.entries.some(e=>e.type==='in'&&(e.logged||e.actual)==='09:40')&&current.entries.some(e=>e.type==='out'&&(e.logged||e.actual)==='21:00')&&Number(current.pauseMinutes)===45;const hasNewerManualData=!!current?.modifiedAt||current?.entries?.some(e=>e.edited||e.source==='manual');if(!hasVerifiedPair&&!hasNewerManualData)migrated.days['2026-03-24']=clone(verifiedMarch24)}
Object.entries(VERIFIED_CURRENT_DAYS).forEach(([date,verified])=>{const current=migrated.days[date];const hasEntries=Array.isArray(current?.entries)&&current.entries.length>0;const hasNewerLocal=!!current?.modifiedAt&&current.modifiedAt>verified.modifiedAt;if(!hasEntries&&!hasNewerLocal)migrated.days[date]=clone(verified)});
Object.keys(migrated.days).filter(k=>k<TRACKING_START_DATE).forEach(k=>delete migrated.days[k]);
}
function normalizeSettingsForCurrentSchema(migrated){
const s=migrated.settings;
s.targetRules=normalizeTargetRules(s.targetRules);s.holidayRegionRules=normalizeHolidayRegionRules(s.holidayRegionRules);s.targetMinutes=targetMinutesFromSettings(todayKey(),s);s.holidayRegion=holidayRegionFromSettings(todayKey(),s);
for(const d of Object.values(migrated.days)){const generatedName=computedHolidayNameForSettings(d.date,s);if(generatedName&&d.sourceYear&&dayAbsenceCode(d)==='holiday'&&!d.edited){d.generatedHoliday=true;d.absence='Feiertag';d.absenceCode='holiday';d.absenceDuration='full';d.holiday=generatedName}}
if(!s.vacationEntitlements||typeof s.vacationEntitlements!=='object'||Array.isArray(s.vacationEntitlements))s.vacationEntitlements={};
for(const [year,value] of Object.entries(s.vacationEntitlements)){if(!/^\d{4}$/.test(year)||!value||typeof value!=='object'){delete s.vacationEntitlements[year];continue}let days=Math.max(0,Number(value.days)||0),carryover=Math.max(0,Number(value.carryover)||0),corrected=false;if(days>60){days=30;corrected=true}if(carryover>60){carryover=0;corrected=true}s.vacationEntitlements[year]={days,carryover,...(corrected?{correctedBy:'v5.44'}:{})}}
applyOneTimeMigrations(migrated,s);
if(typeof s.lastExternalBackupAt!=='string')s.lastExternalBackupAt='';if(typeof s.employeeName!=='string')s.employeeName='';if(typeof s.freeChristmasEve!=='boolean')s.freeChristmasEve=true;if(typeof s.freeNewYearsEve!=='boolean')s.freeNewYearsEve=true;if(typeof s.reportSignature!=='boolean')s.reportSignature=true;if(typeof s.todayWidgetEnabled!=='boolean')s.todayWidgetEnabled=true;if(typeof s.bookingSoundEnabled!=='boolean')s.bookingSoundEnabled=false;s.bookingToneProfile=normalizeBookingToneProfile(s.bookingToneProfile);if(typeof s.countdownCelebratedDate!=='string')s.countdownCelebratedDate=null;if(typeof s.showWeekends!=='boolean')s.showWeekends=false;
if(!s.legacyBalanceCheckpoint&&Number.isFinite(Number(s.balanceCheckpointMinutes)))s.legacyBalanceCheckpoint={date:s.balanceCheckpointDate||'2026-07-22',minutes:Number(s.balanceCheckpointMinutes),version:s.balanceCheckpointVersion||2};
s.startBalanceMinutes=0;s.trackingStartDate=TRACKING_START_DATE;s.calculationVersion=CALCULATION_VERSION;s.importDataVersion=IMPORT_DATA_VERSION;s.schemaVersion=CURRENT_SCHEMA;
delete s.balanceCheckpointDate;delete s.balanceCheckpointMinutes;delete s.balanceCheckpointVersion;delete s.correction20260727Applied;
return s;
}
function normalizeDayForCurrentSchema(d){
if(!Array.isArray(d.entries))d.entries=[];d.entries=d.entries.map(e=>({type:e.type==='out'?'out':'in',actual:e.actual||'',logged:e.logged||roundLogged(e.actual||'00:00',e.type==='out'?'out':'in'),source:e.source||((d.sourceYear&&!d.edited)?'excel':'manual'),createdAt:e.createdAt||null,edited:!!e.edited,...(e.editedAt?{editedAt:e.editedAt}:{})}));if(!Number.isFinite(Number(d.pauseMinutes)))d.pauseMinutes=0;if(d.absence==='Halber Urlaub'){d.absence='Urlaub';d.absenceCode='vacation';d.absenceDuration='half'}if(d.absence==='Gleittag'){d.absence='Zeitausgleich';d.absenceCode='timeOff'}const rawCode=String(d.absenceCode||'').toLowerCase(),label=String(d.absence||'').toLowerCase();if(rawCode==='u'||rawCode==='vacation'||label.includes('urlaub'))d.absenceCode='vacation';else if(rawCode==='k'||rawCode==='sick'||label.includes('krank'))d.absenceCode='sick';else if(rawCode==='timeoff'||rawCode==='time_off'||label.includes('gleit')||label.includes('zeitausgleich'))d.absenceCode='timeOff';else if(rawCode==='holiday'||d.holiday||label.includes('feiertag'))d.absenceCode='holiday';else if(rawCode==='free'||label.includes('frei'))d.absenceCode='free';else if(d.absence)d.absenceCode='other';else d.absenceCode=null;if(d.absence&&!d.absenceDuration)d.absenceDuration='full';if(d.absenceNote==null)d.absenceNote='';if(!d.entries.length&&!d.absence&&Number(d.pauseMinutes)>0){d.legacyOrphanPauseMinutes=Number(d.pauseMinutes);d.pauseMinutes=0;d.dataCorrection=d.dataCorrection||'Pause ohne Arbeitszeitbuchung entfernt; Tag bleibt offen.'}if(MIXED_IMPORT_VACATION_DATES.has(d.date)&&d.absence==='Urlaub'&&!d.edited){d.legacyImportAbsence={label:d.absence,code:d.absenceCode,duration:d.absenceDuration};clearAbsenceFields(d);d.dataCorrection='Urlaubkennzeichen entfernt; Buchungen gelten als regulärer Arbeitstag.'}if(d.date==='2025-12-15'&&d.absence==='Urlaub'&&d.entries.length===1&&(d.entries[0].logged||d.entries[0].actual)==='00:00'){d.legacyImportEntries=clone(d.entries);d.entries=[];d.dataCorrection='Fehlerhafte Einzelbuchung 00:00 entfernt; Urlaub bleibt bestehen.'}if(CONFIRMED_TIME_OFF_DATES.has(d.date)&&!d.entries.length&&!d.edited){d.absence='Zeitausgleich';d.absenceCode='timeOff';d.absenceDuration='full';d.absenceNote='';d.dataCorrection='Als bestätigter Gleittag gekennzeichnet.'}delete d.absenceMinutes;d.importDataVersion=IMPORT_DATA_VERSION;
}
function migrateState(raw){
const migrated=createMigratedState(raw);
 if(!raw||!(Number(raw.settings?.importDataVersion)>=IMPORT_DATA_VERSION))mergeImportedBaseline(migrated);
const s=normalizeSettingsForCurrentSchema(migrated);
Object.values(migrated.days).forEach(normalizeDayForCurrentSchema);
if(!s.lastEditedDay||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s.lastEditedDay)||s.lastEditedDay<TRACKING_START_DATE)s.lastEditedDay=findLatestRelevantDay(migrated.days);
calculationCache=null;calculationRevision++;return migrated;
}

function findLatestRelevantDay(days){
const t=todayKey();
const candidates=Object.values(days||{}).filter(d=>d.date<=t&&hasMeaningfulData(d)).sort((a,b)=>b.date.localeCompare(a.date));
return candidates[0]?.date||t;
}
function isDateKey(v){return /^\d{4}-\d{2}-\d{2}$/.test(String(v||''))}
function isClock(v){return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v||''))}
function validateDayRecord(day,key){
if(!day||typeof day!=='object'||!isDateKey(day.date||key))return false;
if(!Array.isArray(day.entries))return false;
if(day.entries.some(e=>!e||!['in','out'].includes(e.type)||(e.actual&&!isClock(e.actual))||(e.logged&&!isClock(e.logged))))return false;
if(!Number.isFinite(Number(day.pauseMinutes||0))||Number(day.pauseMinutes||0)<0||Number(day.pauseMinutes||0)>1440)return false;
return true;
}
function validateStateShape(raw){
if(!raw||typeof raw!=='object')throw new Error('Backup enthält kein Datenobjekt.');
if(raw.format===BACKUP_FORMAT)raw=raw.state;
if(raw.compact===true){
if(!raw.settings||typeof raw.settings!=='object'||!raw.overrides||typeof raw.overrides!=='object')throw new Error('Kompakter Speicherstand ist unvollständig.');
Object.entries(raw.overrides).forEach(([k,d])=>{if(!validateDayRecord(d,k))throw new Error(`Ungültiger Tag: ${k}`)});
return raw;
}
if(!raw.days||typeof raw.days!=='object'||!raw.settings||typeof raw.settings!=='object')throw new Error('Backup-Struktur ist unvollständig.');
Object.entries(raw.days).forEach(([k,d])=>{if(!validateDayRecord(d,k))throw new Error(`Ungültiger Tag: ${k}`)});
return raw;
}
function compactState(full){const overrides={};Object.entries(full.days||{}).forEach(([k,d])=>{const original=IMPORTED_BY_DATE[k];if(!original||isProtectedLocalDay(d)||JSON.stringify(d)!==JSON.stringify(original))overrides[k]=d});return{compact:true,schemaVersion:CURRENT_SCHEMA,appVersion:APP_VERSION,settings:full.settings,overrides}}
function expandCompact(raw){
const days=Object.fromEntries(IMPORTED.map(d=>[d.date,clone(d)]));
Object.entries(raw.overrides||{}).forEach(([k,d])=>{days[k]=clone(d)});
return{days,settings:clone(raw.settings||{})};
}
function parseStored(raw){
const parsed=validateStateShape(JSON.parse(raw));
return parsed.compact===true?expandCompact(parsed):parsed;
}
function loadState(){
const primary=localStorage.getItem(STORAGE_KEY);if(primary){try{const loaded=migrateState(parseStored(primary));lastSavedFingerprint=localStateFingerprint(primary);return loaded}catch(e){try{localStorage.setItem(STORAGE_CORRUPT_KEY,primary)}catch(_e){}for(const key of [...STORAGE_BACKUP_KEYS,STORAGE_BACKUP_KEY]){const backup=localStorage.getItem(key);if(!backup)continue;try{storageNotice='Der Hauptspeicher war beschädigt. Eine interne Sicherung wurde geladen.';lastSavedFingerprint=localStateFingerprint(backup);localStorage.removeItem(STORAGE_KEY);return migrateState(parseStored(backup))}catch(_e){}}storageNotice='Gespeicherte Daten konnten nicht gelesen werden. Der beschädigte Stand wurde separat erhalten.'}}
return migrateState(null)
}
function saveState({force=false}={}){
calculationCache=null;calculationRevision++;try{const compact=compactState(state),fingerprint=JSON.stringify(compact);if(!force&&fingerprint===lastSavedFingerprint)return true;const payload=JSON.stringify({...compact,savedAt:new Date().toISOString()}),previous=localStorage.getItem(STORAGE_KEY);if(previous&&localStateFingerprint(previous)!==fingerprint)rotateLocalBackups(previous);localStorage.setItem(STORAGE_KEY,payload);lastSavedFingerprint=fingerprint;const recovered=storageWriteFailed;storageWriteFailed=false;if(recovered){storageNotice='';if(typeof hideToast==='function')hideToast()}return true}catch(e){storageWriteFailed=true;storageNotice='Speichern fehlgeschlagen. Bitte ein JSON-Backup exportieren und freien Gerätespeicher prüfen.';if(typeof showToast==='function')showToast(storageNotice);console.error('Arbeitszeit: Speichern fehlgeschlagen',e);return false}
}
function touchDay(k){state.settings.lastEditedDay=k;state.settings.lastActivityAt=new Date().toISOString();saveState()}
function dayObject(k,create=false){
if(state.days[k])return state.days[k];
const d={date:k,entries:[],pauseMinutes:0,absence:null,note:'',archived:Number(k.slice(0,4))<new Date().getFullYear(),sourceYear:null};
if(create)state.days[k]=d;
return d;
}
function easterSunday(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=((h+l-7*m+114)%31)+1;return new Date(y,month-1,day,12)}
function addDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return dateKey(x)}

function repentanceDay(y){const d=new Date(y,10,22,12);while(d.getDay()!==3)d.setDate(d.getDate()-1);return dateKey(d)}
function publicHolidaysForRegion(y,region){
const e=easterSunday(y),h={};h[`${y}-01-01`]='Neujahr';h[addDays(e,-2)]='Karfreitag';h[addDays(e,1)]='Ostermontag';h[`${y}-05-01`]='Tag der Arbeit';h[addDays(e,39)]='Christi Himmelfahrt';h[addDays(e,50)]='Pfingstmontag';h[`${y}-10-03`]='Tag der Deutschen Einheit';h[`${y}-12-25`]='1. Weihnachtsfeiertag';h[`${y}-12-26`]='2. Weihnachtsfeiertag';
if(['BW','BY','ST'].includes(region))h[`${y}-01-06`]='Heilige Drei Könige';if(region==='BE'||(region==='MV'&&y>=2023))h[`${y}-03-08`]='Internationaler Frauentag';if(region==='BB'){h[addDays(e,0)]='Ostersonntag';h[addDays(e,49)]='Pfingstsonntag'}if(['BW','BY','HE','NW','RP','SL'].includes(region))h[addDays(e,60)]='Fronleichnam';if(region==='SL')h[`${y}-08-15`]='Mariä Himmelfahrt';if(region==='TH')h[`${y}-09-20`]='Weltkindertag';if(['BB','HB','HH','MV','NI','SN','ST','SH','TH'].includes(region))h[`${y}-10-31`]='Reformationstag';if(['BW','BY','NW','RP','SL'].includes(region))h[`${y}-11-01`]='Allerheiligen';if(region==='SN')h[repentanceDay(y)]='Buß- und Bettag';return h
}
function computedHolidayNameForSettings(k,settings){const y=Number(k.slice(0,4)),region=holidayRegionFromSettings(k,settings),name=publicHolidaysForRegion(y,region)[k];if(name)return name;if(k.endsWith('-12-24')&&settings?.freeChristmasEve!==false)return'Heiligabend (betrieblich frei)';if(k.endsWith('-12-31')&&settings?.freeNewYearsEve!==false)return'Silvester (betrieblich frei)';return null}
function computedHolidayName(k){return computedHolidayNameForSettings(k,state.settings)}
function ensureHolidayYear(y){
let changed=false;const holidays={};for(const k of dateRange(`${y}-01-01`,`${y}-12-31`)){const name=computedHolidayName(k);if(name)holidays[k]=name}
for(const [k,name] of Object.entries(holidays)){const current=state.days[k],canGenerate=!current||current.generatedHoliday&&!current.edited||(!hasMeaningfulData(current)&&!current.sourceYear);if(!canGenerate)continue;const d=current||{date:k,entries:[],pauseMinutes:0,note:'',sourceYear:null};if(d.absence!=='Feiertag'||d.absenceCode!=='holiday'||d.holiday!==name||!d.generatedHoliday){d.absence='Feiertag';d.absenceCode='holiday';d.absenceDuration='full';d.absenceNote='';d.holiday=name;d.generatedHoliday=true;d.archived=y<new Date().getFullYear();state.days[k]=d;changed=true}}
Object.values(state.days).filter(d=>d.generatedHoliday&&!d.edited&&d.date.startsWith(`${y}-`)&&!holidays[d.date]).forEach(d=>{if((d.entries||[]).length||Number(d.pauseMinutes)||normalizeNoteText(d.note)){clearAbsenceFields(d);delete d.holiday;delete d.generatedHoliday}else delete state.days[d.date];changed=true});return changed
}
function ensureHolidayYears(fromYear=Number(TRACKING_START_DATE.slice(0,4)),toYear=new Date().getFullYear()+1){let changed=false;for(let y=fromYear;y<=toYear;y++)changed=ensureHolidayYear(y)||changed;return changed}
function absenceCodeFromLabel(label){
const v=String(label||'').toLowerCase();
if(v.includes('urlaub'))return'vacation';
if(v.includes('krank'))return'sick';
if(v.includes('gleit')||v.includes('zeitausgleich'))return'timeOff';
if(v.includes('feiertag'))return'holiday';
if(v.includes('frei'))return'free';
return label?'other':null;
}
function dayAbsenceCode(d){
if(!d)return null;const raw=String(d.absenceCode||'').toLowerCase(),label=String(d.absence||'').toLowerCase();
if(raw==='u'||raw==='vacation'||label.includes('urlaub'))return'vacation';
if(raw==='k'||raw==='sick'||label.includes('krank'))return'sick';
if(raw==='timeoff'||raw==='time_off'||label.includes('gleit')||label.includes('zeitausgleich'))return'timeOff';
if(raw==='holiday'||d.holiday||label.includes('feiertag'))return'holiday';
if(raw==='free'||label.includes('frei'))return'free';
return d.absence?'other':null;
}
function absenceLabel(code){return({vacation:'Urlaub',sick:'Krankheit',timeOff:'Zeitausgleich',other:'Sonstige Abwesenheit',holiday:'Feiertag',free:'Frei'})[code]||'Sonstige Abwesenheit'}
function absenceDuration(d){return d?.absenceDuration==='half'||d?.absence==='Halber Urlaub'?'half':'full'}
function absenceFraction(d){return absenceDuration(d)==='half'?0.5:1}
function absenceGroupDays(groupId){return groupId?Object.values(state.days).filter(d=>d.absenceGroupId===groupId).sort((a,b)=>a.date.localeCompare(b.date)):[]}
function hasFullAbsence(d){return !!(d?.absence&&absenceDuration(d)==='full')}
function clearAbsenceFields(d){
d.absence=null;d.absenceCode=null;d.absenceDuration=null;d.absenceMinutes=0;d.absenceNote='';d.absenceGroupId=null;d.absenceCreatedAt=null;d.absenceUpdatedAt=null;
}
function dateRange(from,to){const a=parseDateKey(from),b=parseDateKey(to),r=[];for(let d=new Date(a);d<=b;d.setDate(d.getDate()+1))r.push(dateKey(d));return r}
function holidayNameForDate(k){const d=state.days[k];if(d?.holiday&&!d.generatedHoliday)return d.holiday;return computedHolidayName(k)||d?.holiday||null}
function scheduledTargetMinutes(k){if(k<TRACKING_START_DATE)return 0;const wd=parseDateKey(k).getDay();return wd>=1&&wd<=5&&!holidayNameForDate(k)?targetMinutesFromSettings(k,state.settings):0}
function targetMinutesForDate(k,d=state.days[k]||null){
const base=scheduledTargetMinutes(k),code=dayAbsenceCode(d);if(!code)return base;
if(code==='timeOff')return base;
if(['vacation','sick','holiday','free','other'].includes(code))return absenceDuration(d)==='half'?Math.round(base/2):0;
return base;
}
function isAbsenceWorkday(k){return scheduledTargetMinutes(k)>0}
function newAbsenceGroupId(){return `absence-${Date.now()}-${Math.random().toString(36).slice(2,8)}`}
function formatDayCount(v){return Number.isInteger(v)?String(v):String(v).replace('.',',')}
function normalizedEntryTimeline(entries,field='logged'){
let previous=null;const values=[];
for(const entry of entries||[]){
const value=entry?.[field]||entry?.actual||entry?.logged;if(!isClock(value))return null;
const clock=minutes(value);let current=clock;
if(previous!==null){
const dayOffset=Math.floor(previous/1440),previousClock=previous%1440;current=clock+dayOffset*1440;
if(current<previous){
// Ein Tageswechsel ist nur bei einem deutlichen Sprung über Mitternacht plausibel.
// Kleine Rücksprünge sind Überschneidungen und dürfen nicht als Folgetag interpretiert werden.
if(previousClock-clock<360)return null;
current+=1440;
}
}
values.push(current);previous=current;
}
return values;
}
function validateEntries(entries){
entries=entries||[];let plausible=true;
entries.forEach((e,i)=>{if(e.type!==(i%2===0?'in':'out')||!isClock(e.actual)||!isClock(e.logged))plausible=false});
const actual=normalizedEntryTimeline(entries,'actual'),logged=normalizedEntryTimeline(entries,'logged');
if(entries.length&&(!actual||!logged))plausible=false;
if(actual)for(let i=1;i<actual.length;i++)if(actual[i]<actual[i-1])plausible=false;
if(logged)for(let i=1;i<logged.length;i++)if(logged[i]-logged[i-1]<5)plausible=false;
const complete=entries.length>0&&entries.length%2===0&&entries.every((e,i)=>e.type===(i%2===0?'in':'out'))&&!!actual&&!!logged;
return{complete,plausible,actual,logged};
}
function calculateDay(d,cutoff=todayKey()){
const k=d?.date||cutoff,target=targetMinutesForDate(k,d),entries=d?.entries||[],validation=validateEntries(entries),enteredPause=Math.max(0,Number(d?.pauseMinutes)||0),beforeStart=k<TRACKING_START_DATE,future=k>cutoff,today=k===cutoff;
if(beforeStart||future)return{gross:0,net:0,target:beforeStart?0:target,diff:0,complete:true,plausible:true,workedNet:0,appliedPause:0,enteredPause,counted:false,missing:false,incomplete:false};
let gross=0;
if(validation.plausible&&validation.logged)for(let i=0;i+1<entries.length;i+=2)gross+=validation.logged[i+1]-validation.logged[i];
const pausePlausible=enteredPause<=gross,valid=validation.complete&&validation.plausible&&pausePlausible,partial=!validation.complete&&validation.plausible&&pausePlausible&&gross>0,net=valid||(!today&&partial)?Math.max(0,gross-enteredPause):0,code=dayAbsenceCode(d),hasAbsence=!!code;
let counted=false;if(!today)counted=target>0||entries.length>0||hasAbsence||!!holidayNameForDate(k);else counted=valid||(hasAbsence&&(target===0||(code==='timeOff'&&absenceDuration(d)==='full')));
const missing=!today&&target>0&&!entries.length&&(!hasAbsence||absenceDuration(d)==='half'),incomplete=entries.length>0&&!valid;
return{gross,net,target,diff:counted?net-target:0,complete:validation.complete&&pausePlausible,plausible:validation.plausible&&pausePlausible,workedNet:net,appliedPause:valid||(!today&&partial)?enteredPause:0,enteredPause,counted,missing,incomplete};
}
const METRIC_KEYS=['net','target','pause','diff','vacation','sick','timeOff','other','incomplete','missing'];
function emptyMetric(){return{net:0,target:0,pause:0,diff:0,vacation:0,sick:0,timeOff:0,other:0,incomplete:0,missing:0}}
function metricForDay(d,cutoff=todayKey()){
const c=calculateDay(d,cutoff),code=dayAbsenceCode(d),fraction=absenceFraction(d);if(!c.counted)return {...emptyMetric(),vacation:d.date===cutoff&&code==='vacation'?fraction:0,sick:d.date===cutoff&&code==='sick'?fraction:0,timeOff:d.date===cutoff&&code==='timeOff'?fraction:0,incomplete:c.incomplete?1:0};
return{net:c.net,target:c.target,pause:c.appliedPause,diff:c.diff,vacation:code==='vacation'?fraction:0,sick:code==='sick'?fraction:0,timeOff:code==='timeOff'?fraction:0,other:d?.absence&&!['vacation','sick','timeOff','holiday','free'].includes(code)?fraction:0,incomplete:c.incomplete?1:0,missing:c.missing?1:0};
}
function addMetric(a,b){for(const k of METRIC_KEYS)a[k]=(a[k]||0)+(b[k]||0);return a}
function isCountable(d,cutoff=todayKey()){return calculateDay(d,cutoff).counted}
function calendarRecords(start,end){const rows=[];if(end<start)return rows;for(const k of dateRange(start,end)){const d=dayObject(k),c=calculateDay(d,todayKey());if(c.counted||hasMeaningfulData(d)||holidayNameForDate(k)||k===todayKey())rows.push(d)}return rows}
function ledger(){
const cutoff=todayKey(),signature=`${calculationRevision}|${cutoff}|${JSON.stringify(state.settings.targetRules)}|${JSON.stringify(state.settings.holidayRegionRules)}|${state.settings.startBalanceMinutes}|${state.settings.freeChristmasEve}|${state.settings.freeNewYearsEve}`;
if(calculationCache?.signature===signature)return calculationCache;
let balance=Number(state.settings.startBalanceMinutes)||0;const balances={},metrics={};
for(const k of dateRange(TRACKING_START_DATE,cutoff)){const d=dayObject(k),m=metricForDay(d,cutoff);balance+=m.diff;balances[k]=balance;metrics[k]=m}
calculationCache={signature,cutoff,balances,metrics,closing:balance};return calculationCache;
}
function aggregateLedgerRange86(from,to){const sum=emptyMetric(),l=ledger(),start=from<TRACKING_START_DATE?TRACKING_START_DATE:from,end=endMin(to,l.cutoff);if(start<=end)for(const k of dateRange(start,end))addMetric(sum,l.metrics[k]||emptyMetric());return sum}
function balanceThrough(k){const start=Number(state.settings.startBalanceMinutes)||0;if(k<TRACKING_START_DATE)return start;const l=ledger();if(k>=l.cutoff)return l.closing;return Object.prototype.hasOwnProperty.call(l.balances,k)?l.balances[k]:start}
function balanceBefore(k){const d=parseDateKey(k);d.setDate(d.getDate()-1);return balanceThrough(dateKey(d))}
function dayStatus(d){
const entries=d?.entries||[],code=dayAbsenceCode(d);if(code&&entries.length)return absenceDuration(d)==='half'?(calculateDay(d).incomplete?'Unvollständige Buchung am halben Abwesenheitstag':'Halbe Abwesenheit + Arbeitszeit'):'Abwesenheit + Arbeitszeit';if(code)return'Abwesenheit erfasst';
if(!entries.length)return'Keine Buchung';if(entries[0]?.type==='out')return'Kommen fehlt';
for(let i=0;i<entries.length;i++){const expected=i%2===0?'in':'out';if(entries[i]?.type!==expected)return expected==='in'?'Kommen fehlt':'Gehen fehlt'}
const c=calculateDay(d);if(!c.plausible)return'Unvollständig';if(entries.at(-1)?.type==='in')return'Gehen fehlt';return c.complete?'Vollständig':'Unvollständig';
}
function entrySource(d,e){if(e?.source==='capture')return 'Erfassung';if(e?.source==='manual')return 'Manuell';if(d.edited||e?.edited)return 'Nachträglich geändert';if(d.sourceYear&&!d.capturedAfterImport)return `Import ${d.sourceYear}`;return 'Erfassung'}
function clearPendingUndo(){
if(!uiState.pendingUndo)return;
clearTimeout(uiState.pendingUndo.timer);uiState.pendingUndo=null;
}
function hideToast(){const t=$('toast');if(!t)return;t.classList.remove('show');t.replaceChildren()}
function showToast(msg){
clearPendingUndo();const t=$('toast');if(!t)return;t.replaceChildren();const span=document.createElement('span');span.textContent=storageWriteFailed?storageNotice:msg;t.appendChild(span);t.classList.add('show');clearTimeout(showToast.timer);if(!storageWriteFailed)showToast.timer=setTimeout(hideToast,2300)
}
function showUndoToast(message,undo){
if(storageWriteFailed){showToast(storageNotice);return}clearPendingUndo();const t=$('toast');t.replaceChildren();const span=document.createElement('span');span.textContent=message;const button=document.createElement('button');button.type='button';button.textContent='Rückgängig';button.addEventListener('click',()=>{const action=uiState.pendingUndo?.undo;clearPendingUndo();hideToast();if(action)action()});t.append(span,button);t.classList.add('show');clearTimeout(showToast.timer);const timer=setTimeout(()=>{uiState.pendingUndo=null;hideToast()},5200);uiState.pendingUndo={undo,timer};
}
function updateDayQuickButton(){
const button=$('timesQuickAddBtn');if(!button)return;
const visible=$('times').classList.contains('active')&&uiState.currentView==='day'&&!document.body.classList.contains('modal-open');
button.hidden=!visible;
}
function showScreen(id){
document.body.classList.toggle('today-fixed',id==='today');
document.body.classList.toggle('times-shadowless',id==='times');
document.querySelectorAll('.screen').forEach(screen=>screen.classList.toggle('active',screen.id===id));
document.querySelectorAll('.tabbar button').forEach(button=>button.classList.toggle('active',button.dataset.screen===id));
if(id==='today'){uiState.widgetStatusKey=null;renderToday()}
if(id==='times'){renderReports();renderTimes()}
if(id==='reports'){renderVacationOverview();renderBackupReminder()}
if(id==='settings'){renderSettings();renderBackupReminder()}
updateDayQuickButton();
document.querySelector('.app').scrollTo(0,0);window.scrollTo(0,0);
}
function nextActionForDay(d){const last=(d.entries||[]).at(-1);return !last||last.type==='out'?'in':'out'}
function rawRoundedMinutes(t,type){const m=minutes(t);return type==='in'?Math.ceil(m/5)*5:Math.floor(m/5)*5}
function punchAvailability(d,type,actual=hm()){
const entries=d.entries||[],expected=nextActionForDay(d),last=entries.at(-1),loggedMinutes=rawRoundedMinutes(actual,type);
if(type!==expected)return{allowed:false,expected,loggedMinutes,loggedText:clockFromMinutes(loggedMinutes),availableAt:null,reason:'sequence'};
if(loggedMinutes>=1440)return{allowed:false,expected,loggedMinutes,loggedText:'00:00',availableAt:'morgen',reason:'day-boundary'};
if(!last)return{allowed:true,expected,loggedMinutes,loggedText:clockFromMinutes(loggedMinutes),availableAt:null,reason:null};
const previous=minutes(last.logged||roundLogged(last.actual,last.type)),minimum=previous+5;
if(minimum>=1440)return{allowed:false,expected,loggedMinutes,loggedText:clockFromMinutes(loggedMinutes),availableAt:'morgen',reason:'day-boundary'};
const allowed=loggedMinutes>=minimum;
const actualThreshold=type==='in'?Math.max(0,minimum-4):minimum;
return{allowed,expected,loggedMinutes,loggedText:clockFromMinutes(loggedMinutes),minimum,availableAt:clockFromMinutes(actualThreshold),reason:allowed?null:'minimum-gap'};
}
function resetPunchClass(button){button.classList.remove('active','waiting','booked','blocked')}
function applyPunchVisual(button,statusEl,clockEl,{kind,status,clock,disabled}){
resetPunchClass(button);button.classList.add(kind);button.disabled=disabled;statusEl.textContent=status;clockEl.textContent=clock;
}
function updateTodayPunchState(){
const d=dayObject(todayKey()),type=nextActionForDay(d),availability=punchAvailability(d,type,hm());
const button=$('punchAction'),label=$('punchActionLabel'),status=$('punchActionStatus'),clock=$('punchActionClock');
button.dataset.punch=type;button.classList.toggle('punch-in',type==='in');button.classList.toggle('punch-out',type==='out');
label.textContent=type==='in'?'Kommen':'Gehen';
button.querySelector('.punch-icon-box').innerHTML=type==='in'
?'<svg class="icon" viewBox="0 0 32 32"><path class="door" d="M11 5.5h12v21H11"/><path d="M4.5 16h16M15.5 10.5 21 16l-5.5 5.5"/></svg>'
:'<svg class="icon" viewBox="0 0 32 32"><path class="door" d="M9 5.5h10v21H9"/><path d="M13 16h14M21.5 10.5 27 16l-5.5 5.5"/></svg>';
if(hasFullAbsence(d)){applyPunchVisual(button,status,clock,{kind:'blocked',status:'Abwesenheit eingetragen',clock:'–',disabled:true});return}
applyPunchVisual(button,status,clock,{kind:availability.allowed?'active':'waiting',status:availability.allowed?'Jetzt möglich':availability.availableAt==='morgen'?'Erst morgen wieder möglich':`möglich ab ${availability.availableAt}`,clock:availability.loggedText,disabled:!availability.allowed});
}
function minimumBreakMinutes(workMinutes){
const work=Math.max(0,Number(workMinutes)||0);
if(work>540)return 45;
if(work>360)return 30;
return 0;
}
function liveGrossMinutes(d,now=new Date()){
const entries=d?.entries||[],validation=validateEntries(entries);let gross=0;
const paired=entries.length-(entries.length%2);if(validation.logged)for(let i=0;i+1<paired;i+=2)gross+=validation.logged[i+1]-validation.logged[i];
const last=entries.at(-1);if(last?.type==='in'&&isClock(last.logged||last.actual)){const from=minutes(last.logged||last.actual),to=now.getHours()*60+now.getMinutes();if(to>=from)gross+=to-from}
return Math.max(0,gross);
}
function countdownSnapshot(d,now=new Date()){
 const v=todayWidgetFacts(d,now),requiredWork=v.target,workedNet=v.net;
 const remainingWork=Math.max(0,requiredWork-workedNet),achieved=requiredWork>0&&v.valid&&v.hasEntries&&remainingWork===0&&!hasFullAbsence(d);
 return{target:requiredWork,requiredWork,gross:v.workGross,workedNet,manualPause:v.manual,bookingPause:v.booking,totalPause:v.pause,requiredBreak:0,pauseRemaining:0,remainingWork,achieved,active:v.active,hasEntries:v.hasEntries,progress:requiredWork?Math.min(1,workedNet/requiredWork):0,overtime:Math.max(0,workedNet-requiredWork),now};
}
function stopConfetti(){
clearTimeout(uiState.confettiTimer);uiState.confettiTimer=null;
const layer=$('confettiLayer');if(layer){layer.classList.remove('active');layer.replaceChildren()}
}
function triggerGoalConfetti(){
const layer=$('confettiLayer');if(!layer)return;
stopConfetti();layer.classList.add('active');
const banner=document.createElement('div');banner.className='goal-celebration';banner.textContent='Tagesziel erreicht!';layer.appendChild(banner);
if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
const colors=['#20a553','#1475ff','#f4b400','#d64b4b','#a94bc2'];
for(let i=0;i<72;i++){
const piece=document.createElement('i'),shape=i%5===0?'round':i%4===0?'strip':'';
piece.className=`confetti-piece ${shape}`.trim();
piece.style.setProperty('--x',`${Math.random()*100}%`);
piece.style.setProperty('--w',`${5+Math.random()*7}px`);
piece.style.setProperty('--h',`${shape==='strip'?3:7+Math.random()*8}px`);
piece.style.setProperty('--c',colors[i%colors.length]);
piece.style.setProperty('--drift',`${-90+Math.random()*180}px`);
piece.style.setProperty('--rotation',`${360+Math.random()*900}deg`);
piece.style.setProperty('--delay',`${Math.random()*.28}s`);
piece.style.setProperty('--duration',`${1.55+Math.random()*.4}s`);
layer.appendChild(piece);
}
}
uiState.confettiTimer=setTimeout(stopConfetti,2050);
}
function maybeCelebrateCountdown(snapshot){
if(!state.settings.todayWidgetEnabled||!snapshot?.achieved||state.settings.countdownCelebratedDate===todayKey())return;
state.settings.countdownCelebratedDate=todayKey();saveState();triggerGoalConfetti();
}
function updateCountdown({allowCelebrate=true}={}){
  renderTodayWidget(allowCelebrate);
}
function updateClock(){
 rolloverTick91();
 if(lastIssueIndicatorDate!==todayKey())renderWorkdayIssueIndicators();
const dateEl=$('todayDateShort');if(dateEl)dateEl.textContent=new Intl.DateTimeFormat('de-DE',{weekday:'long',day:'2-digit',month:'long',year:'numeric'}).format(new Date());
if(document.body.classList.contains('today-fixed')){updateTodayPunchState();updateCountdown();updateLiveDaySaldo()}
}

function liveTodayBalanceMinutes(d,now=new Date()){return todayWidgetFacts(d,now).diff}
function derivedBookingPauseMinutes(entries,field='logged'){
entries=entries||[];if(entries.length<3)return 0;
const timeline=normalizedEntryTimeline(entries,field);if(!timeline)return 0;
let total=0;
for(let i=1;i<entries.length-1;i+=2){
if(entries[i]?.type!=='out'||entries[i+1]?.type!=='in')continue;
total+=Math.max(0,timeline[i+1]-timeline[i]);
}
return total;
}
function renderTodayCapture(d){
const entries=d.entries||[],count=entries.length;$('todayBookingCount').textContent=`${count} ${count===1?'Eintrag':'Einträge'}`;
const rows=entries.map((entry,index)=>{
const label=entry.type==='out'?'Gehen':'Kommen';
const documented=entry.logged||roundLogged(entry.actual,entry.type),actual=entry.actual||documented,showActual=actual&&documented&&actual!==documented;
return `<button type="button" class="today-timeline-row ${entry.type}" onclick="openSingleEntryEditor('${todayKey()}',${index})" aria-label="${esc(label)} um ${esc(documented)} bearbeiten"><span class="today-timeline-line" aria-hidden="true"><i></i></span><span class="today-timeline-time">${esc(documented)}</span><span class="today-timeline-copy"><b>${esc(label)}</b>${showActual?`<small>Tatsächlich ${esc(actual)}</small>`:''}</span><span class="today-timeline-chev" aria-hidden="true">›</span></button>`;
}).join('');
const empty=!entries.length?`<button type="button" class="today-timeline-empty" onclick="openTodayInTimes()"><span><b>Noch keine Buchungen</b><small>${esc(hasFullAbsence(d)?'Für die heutige Abwesenheit sind keine Arbeitszeitbuchungen erforderlich.':'Starte den Tag mit „Kommen“.')}</small></span><span aria-hidden="true">›</span></button>`:'';
const balance=liveTodayBalanceMinutes(d),balanceClass=balance>0?'positive':balance<0?'negative':'neutral';
const manualPause=Math.max(0,Number(d.pauseMinutes)||0),bookingPause=derivedBookingPauseMinutes(entries),totalPause=bookingPause+manualPause;
const manualHint=manualPause>0?`<small class="today-pause-manual">${bookingPause>0?`davon ${manualPause} Min. manuell`:'manuell'}</small>`:'';
const pauseRow=(entries.length||totalPause>0)?`<button type="button" class="today-balance-row today-pause-row today-pause-edit" onclick="openTodayQuickCard()" aria-label="Manuelle Pause bearbeiten"><span>Pause</span><b>${manualHint}<span class="today-pause-total">${totalPause} Min.</span><span aria-hidden="true">›</span></b></button>`:'';
const saldo=`<div id="todayLiveSaldo" class="today-balance-row ${balanceClass}"><span>Tagessaldo</span><b>${formatDuration(balance)} Std.</b></div>`;
$('todayCaptureList').innerHTML=`<div class="today-timeline">${empty||rows}</div>${pauseRow}${saldo}`;
}
function openTodayInTimes(){openDayEditor(todayKey())}
/* V5.83: local PCM/WAV, three selectable profiles. */
const bookingSoundSources=new Map();
function normalizeBookingToneProfile(value){return ['standard','wood','warm'].includes(value)?value:'standard'}
function makeBookingTone(type,profile='standard'){
 const rate=24000,duration=profile==='wood'?.26:profile==='warm'?.42:.32,frames=Math.round(rate*duration),bytes=new Uint8Array(44+frames*2),view=new DataView(bytes.buffer);
 const ascii=(offset,s)=>{for(let i=0;i<s.length;i++)bytes[offset+i]=s.charCodeAt(i)};
 ascii(0,'RIFF');view.setUint32(4,bytes.length-8,true);ascii(8,'WAVE');ascii(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);ascii(36,'data');view.setUint32(40,frames*2,true);
 const out=type==='out',tones=out?[680,500]:[760,980];
 for(let i=0;i<frames;i++){const t=i/rate;let sample=0;
 if(profile==='wood'){
   const f=out?520:770;const e=Math.min(1,t/.0015)*Math.exp(-t*48);
   sample=.72*e*(.60*Math.sin(2*Math.PI*f*t)+.26*Math.sin(2*Math.PI*f*2.13*t)+.14*Math.sin(2*Math.PI*f*3.71*t));
 }else if(profile==='warm'){
   const n=t<.115?0:1,local=t-n*.115,f=(out?[659.25,523.25]:[523.25,783.99])[n];
   const env=Math.min(1,local/.012)*Math.exp(-local*11)*Math.max(0,Math.min(1,(duration-t)/.045));
   sample=.62*env*(.86*Math.sin(2*Math.PI*f*local)+.11*Math.sin(4*Math.PI*f*local)+.03*Math.sin(6*Math.PI*f*local));
 }else{
   const n=t<.16?0:1,local=t-n*.16;if(local<.135){const env=Math.min(1,local/.008,(.135-local)/.03);sample=.58*env*(.88*Math.sin(2*Math.PI*tones[n]*local)+.12*Math.sin(4*Math.PI*tones[n]*local))}
 }
 view.setInt16(44+i*2,Math.round(32767*Math.max(-1,Math.min(1,sample))),true)}
 return bytes;
}
function bookingToneLabel(profile){return {standard:'Standard',wood:'Wood Click',warm:'Warm Digital'}[normalizeBookingToneProfile(profile)]}
function bookingToneSource(type,profile=state.settings.bookingToneProfile){
 const direction=type==='out'?'out':'in',p=normalizeBookingToneProfile(profile),key=p+':'+direction;
 if(!bookingSoundSources.has(key))bookingSoundSources.set(key,'data:audio/wav;base64,'+btoa(String.fromCharCode(...makeBookingTone(direction,p))));
 return bookingSoundSources.get(key);
}
function setBookingSoundStatus(message){uiState.bookingSoundStatus=message;const status=$('soundTestStatus');if(status)status.textContent=message}
function stopBookingSound(){const current=uiState.bookingAudio;if(current)current.finish('cancelled')}
function renderBookingSoundControls(){
 if(uiState.settingsCardView!=='sound'||!$('settingsModal')?.classList.contains('open')||!$('soundDraftEnabled'))return;
 const enabled=$('soundDraftEnabled').checked;
 for(const id of ['soundTestIn','soundTestOut']){const el=$(id);if(el)el.disabled=!enabled}
 if(!enabled){stopBookingSound();setBookingSoundStatus('Buchungston zum Testen einschalten.')}
 else if(!uiState.bookingSoundStatus||uiState.bookingSoundStatus==='Buchungston zum Testen einschalten.')setBookingSoundStatus('Kommen oder Gehen zum Testen antippen.');
}
function playBookingSound(type,profile=state.settings.bookingToneProfile,enabled=state.settings.bookingSoundEnabled){
 if(!enabled)return Promise.resolve('disabled');
 stopBookingSound();
 // play() executes synchronously inside the actual user gesture, before await.
 return new Promise(resolve=>{
  let audio,session,previousType,timer,settled=false,token;
  const finish=result=>{
   if(settled)return;settled=true;clearTimeout(timer);
   if(audio){audio.onended=null;audio.onerror=null;try{audio.pause()}catch(_e){}}
   if(session&&previousType!==undefined){try{if(session.type==='playback')session.type=previousType}catch(_e){}}
   if(uiState.bookingAudio===token)uiState.bookingAudio=null;
   if(result==='failed')setBookingSoundStatus('Ton konnte nicht abgespielt werden. Bitte erneut testen und Medienausgabe prüfen.');
   else if(result==='played')setBookingSoundStatus('Tonwiedergabe abgeschlossen. Hörbarkeit am iPhone prüfen.');
   resolve(result);
  };
  token={finish};uiState.bookingAudio=token;
  try{
   try{session=navigator.audioSession;if(session){previousType=session.type;session.type='playback'}}catch(_e){}
   audio=new Audio(bookingToneSource(type,profile));audio.preload='auto';audio.muted=false;audio.volume=1;
   audio.onended=()=>finish('played');audio.onerror=()=>finish('failed');
   timer=setTimeout(()=>finish('failed'),3000);
   const started=audio.play();if(started&&typeof started.catch==='function')started.catch(()=>finish('failed'));
  }catch(e){console.warn('Buchungston konnte nicht wiedergegeben werden.',e);finish('failed')}
 });
}
function testBookingSound(type){if(!$('soundDraftEnabled')?.checked)return;setBookingSoundStatus('Testton wird abgespielt …');return playBookingSound(type,$('soundDraftProfile').value,true)}
function performPunch(type){
 const k=todayKey(),before=state.days[k]?clone(state.days[k]):null,d=clone(dayObject(k)),availability=punchAvailability(d,type,hm());
 if(hasFullAbsence(d)||type!==availability.expected||!availability.allowed){renderToday();showToast('Buchung derzeit nicht möglich');return}
 const actual=hm(),logged=availability.loggedText,stamp=new Date().toISOString();
 d.entries.push({type,actual,logged,source:'capture',createdAt:stamp});d.capturedAfterImport=true;d.modifiedAt=stamp;d.archived=false;
 if(!commitUxDay(k,d))return;
 const post=JSON.stringify(state.days[k]);const soundResult=playBookingSound(type);renderToday();
 try{navigator.vibrate?.(28)}catch(e){}
 showUndoToast(`${type==='in'?'Kommen':'Gehen'} gebucht · ${logged}`,()=>{
   if(JSON.stringify(state.days[k])!==post){showToast('Der Tag wurde inzwischen verändert. Bitte Buchung bearbeiten.');return}
   if(commitUxDay(k,before)){refreshAllDerivedViews();showToast('Buchung rückgängig gemacht')}
 });
 const undo=uiState.pendingUndo;
 soundResult.then(result=>{if(result==='failed'&&undo&&uiState.pendingUndo===undo){const label=$('toast')?.querySelector('span');if(label)label.textContent+=' · Ton nicht verfügbar'}});
}
function bindPunchButton(button){
let pointer=null,cancelled=false;
const isInside=e=>{const r=button.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom};
const reset=()=>{button.classList.remove('pressed','is-pressed');pointer=null;cancelled=false};
button.addEventListener('pointerdown',e=>{
if(button.disabled||(e.pointerType==='mouse'&&e.button!==0))return;
pointer=e.pointerId;cancelled=false;button.classList.add('pressed','is-pressed');
try{button.setPointerCapture(e.pointerId)}catch(_err){}
e.preventDefault();
});
button.addEventListener('pointermove',e=>{
if(e.pointerId!==pointer)return;
const inside=isInside(e);button.classList.toggle('pressed',inside);button.classList.toggle('is-pressed',inside);cancelled=!inside;
e.preventDefault();
});
button.addEventListener('pointerup',e=>{
if(e.pointerId!==pointer)return;
const valid=!cancelled&&isInside(e)&&!button.disabled;reset();if(valid)performPunch(button.dataset.punch);
e.preventDefault();
});
button.addEventListener('pointercancel',reset);
button.addEventListener('lostpointercapture',()=>{if(pointer!==null)reset()});
button.addEventListener('dragstart',e=>e.preventDefault());
}
function setTimesView(v){const key=dateKey(uiState.cursorDate);if(v==='month'&&uiState.weekMonth)uiState.cursorDate=parseDateKey(uiState.weekMonth+'-01');else if(v!=='week'&&key<TRACKING_START_DATE)uiState.cursorDate=parseDateKey(TRACKING_START_DATE);uiState.currentView=v;uiState.monthDrill=null;uiState.yearDrill=null;uiState.monthParentYear=null;uiState.weekMonth=null;uiState.periodPick=null;if(v==='history'){uiState.chartMode='history';uiState.chartSelection=null;}document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===v);b.setAttribute('aria-selected',String(b.dataset.view===v))});renderTimes();updateDayQuickButton()}
function updateTimesWeekendControl(visible,disabled=false){const wrap=$('timesHeaderWeekend'),toggle=$('headerWeekendToggle');if(!wrap||!toggle)return;wrap.classList.toggle('is-hidden',!visible);toggle.checked=!!state.settings.showWeekends||!!disabled;toggle.disabled=!!disabled;wrap.title=disabled?'Wochenende wird angezeigt, weil dort Daten vorhanden sind.':''}
function restoreWeekend88(){const anchor=$('weekendAnchor88'),wrap=$('weekendRow88');if(anchor&&wrap&&wrap.parentElement!==anchor)anchor.appendChild?.(wrap);}
function renderTimes(){
 restoreWeekend88();renderWorkdayIssueIndicators();const v=uiState.currentView,k=dateKey(uiState.cursorDate);
 if(v==='day')renderDayView(k);else if(v==='history'){$('timesContent').innerHTML='';updateTimesWeekendControl(false);renderOvertimeChart()}else renderPeriod86(v,k);
 renderTimesContext();updateDayQuickButton();
}
function renderTimesContext(){
 const v=uiState.currentView,k=dateKey(uiState.cursorDate),date=$('timesJumpDate');
 if(date){date.min=TRACKING_START_DATE;date.max=todayKey();date.value=k<TRACKING_START_DATE?TRACKING_START_DATE:k>todayKey()?todayKey():k}
 const btn=$('timesContextReport');btn.hidden=true;const reportLabel=v==='week'?(uiState.weekMonth?'Wochenabschnitt als PDF':'Wochenbericht als PDF'):v==='day'?'Tagesbericht als PDF':v==='month'?'Monatsbericht als PDF':'Jahresbericht als PDF';btn.setAttribute('aria-label',reportLabel);btn.title=reportLabel;
 $('timesTitle87').textContent='Zeiten';$('accountOpen86').hidden=true;$('accountHero87').hidden=v!=='history';$('accountBack86').hidden=v!=='history';$('times').dataset.period=v;
 $('accountTotal87').textContent=formatDuration(balanceThrough(todayKey()))+' h';$('accountTotal87').className=balanceThrough(todayKey())<0?'red':'green';$('accountDate87').textContent='Stand '+formatDate(todayKey(),{day:'2-digit',month:'2-digit',year:'numeric'});if(v==='history'){renderAccountYears87();const r=overallResult88();const daily=targetMinutesFromSettings(todayKey(),state.settings);$('accountDays88').textContent=daily>0?'Rechnerisch '+(r.closingBalance/daily).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' Arbeitstage':'';$('overallMetrics88').innerHTML='<div><small>Nettoarbeitszeit</small><b>'+periodValue86(r.workedMinutes)+' h</b></div><div><small>Sollzeit</small><b>'+periodValue86(r.targetMinutes)+' h</b></div><div><small>Gesamtdifferenz</small><b>'+formatDuration(r.periodDelta)+' h</b></div>';$('overallIssues90').innerHTML=issueReviewRows90(r.issues);$('overallExtra88').innerHTML=[['Manuelle Pause',periodValue86(r.pauseMinutes)+' h'],['Urlaub genommen',formatDayCount(r.vacationTaken)],['Krankheit',formatDayCount(r.sickDays)],['Zeitausgleich',formatDayCount(r.timeOffDays)],['Sonstige Abwesenheit',formatDayCount(r.otherAbsenceDays)],['Fehlende Tage',r.missingDays],['Unvollständige Tage',r.incompleteDays]].map(([l,n])=>'<div><dt>'+esc(l)+'</dt><dd>'+esc(n)+'</dd></div>').join('');}
 $('timesChartArea').hidden=v!=='history';$('accountBack86').hidden=v!=='history';$('timesPeriodBar86').hidden=false;document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===v);b.setAttribute('aria-selected',String(b.dataset.view===v))});$('contextDayReport88').hidden=v!=='day';
 const bal=balanceThrough(todayKey());$('reportBalance').textContent=formatDuration(bal);$('reportBalance').className=bal<0?'red':'green';renderBackupReminder();syncPeriodAlerts87();
}
function openContextReport(){
 const k=dateKey(uiState.cursorDate),v=uiState.currentView;
 if(v==='day'||v==='week'||v==='month'||v==='year')return openMobileReportFor(v,k,v==='week'?uiState.weekMonth||null:null);
 if(v==='history')return openMobileReportFor('overall',todayKey());
}
function openAccount86(){if(uiState.currentView==='history')return;uiState.accountReturn=uiState.currentView;setTimesView('history');document.querySelector('.app')?.scrollTo(0,0)}
function closeAccount86(){uiState.currentView=uiState.accountReturn||'week';renderTimes();document.querySelector('.app')?.scrollTo(0,0)}
function choosePeriod86(v,key,monthKey=null){
 const scroller=document.querySelector('.app'),sameView=uiState.currentView===v,oldScroll=scroller?.scrollTop||0;
 uiState.currentView=v;uiState.cursorDate=parseDateKey(key<TRACKING_START_DATE&&v!=='week'?TRACKING_START_DATE:key);uiState.weekMonth=monthKey;uiState.periodPick=null;
 document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===v);b.setAttribute('aria-selected',String(b.dataset.view===v))});renderTimes();scroller?.scrollTo(0,sameView?oldScroll:0);
}
function movePeriod86(n){
 const v=uiState.currentView,k=dateKey(uiState.cursorDate),d=parseDateKey(k);let key;
 if(v==='week'){key=addDays(weekStart(k),n*7);if(key<dateKey(weekStart(TRACKING_START_DATE))||key>dateKey(weekStart(todayKey())))return;if(uiState.weekMonth){const [y,m]=uiState.weekMonth.split('-').map(Number),last=dateKey(new Date(y,m,0,12));if(key>last||addDays(parseDateKey(key),6)<uiState.weekMonth+'-01')return}}
 else if(v==='month')key=dateKey(new Date(d.getFullYear(),d.getMonth()+n,1,12));
 else if(v==='year')key=dateKey(new Date(d.getFullYear()+n,0,1,12));else return;
 if(v!=='week'&&(key.slice(0,v==='year'?4:7)<TRACKING_START_DATE.slice(0,v==='year'?4:7)||key>todayKey()))return;
 choosePeriod86(v,key,uiState.weekMonth);
}
function periodValue86(n){return formatDuration(n,{signed:false})}
function syncPeriodAlerts87(){const host=$('periodAlerts87');if(!host)return;const issue=$('timesOpenWorkdays'),backup=$('backupReminder578'),active=!issue.hidden||!backup.hidden;host.innerHTML=(!issue.hidden?'<button type="button" class="period87-extra-row" onclick="$(\'timesOpenWorkdays\').click()">'+esc($('timesOpenWorkdaysTitle').textContent)+' ›</button>':'')+(!backup.hidden?'<button type="button" class="period87-extra-row" onclick="$(\'backupReminder578\').click()">Datensicherung empfohlen ›</button>':'');const flag=$('periodAlertFlag87');if(flag)flag.hidden=!active;}
function renderAccountYears87(){
 const host=$('accountYears87');let rows='';for(let y=Number(todayKey().slice(0,4));y>=earliestYear();y--){const r=yearResult(y);rows+='<button type="button" class="account-year87" onclick="choosePeriod86(\'year\',\''+y+'-01-01\')"><b>'+y+'</b><span class="'+(r.annualDelta<0?'red':'green')+'">'+formatDuration(r.annualDelta)+'</span><b>'+formatDuration(r.closingBalance)+'</b><span aria-hidden="true">›</span></button>'}host.innerHTML='<div class="account-year87 account-head87"><span>Jahr</span><span>Jahressaldo</span><span>Zeitkonto</span><span></span></div>'+rows;
}
function periodPicker87(){
 const v=uiState.currentView,k=dateKey(uiState.cursorDate),max=todayKey(),p=$('periodSelect87'),d=$('periodDay87');
 $('periodPickerTitle87').textContent=v==='week'?'Kalenderwoche auswählen':v==='month'?'Monat auswählen':v==='year'?'Jahr auswählen':'Datum auswählen';
 const opts=[];let current=v==='week'?dateKey(weekStart(k)):v==='month'?k.slice(0,7)+'-01':k.slice(0,4)+'-01-01';
 if(v==='week'){for(let w=dateKey(weekStart(TRACKING_START_DATE));w<=max;w=addDays(parseDateKey(w),7))opts.push([w,isoWeekLabel(w)+' · '+formatDate(w,{day:'2-digit',month:'2-digit'})+' – '+formatDate(addDays(parseDateKey(w),6),{day:'2-digit',month:'2-digit'})])}
 else if(v==='month'){for(let y=earliestYear();y<=Number(max.slice(0,4));y++)for(let m=0;m<12;m++){const key=y+'-'+pad(m+1)+'-01';if(key.slice(0,7)>=TRACKING_START_DATE.slice(0,7)&&key<=max)opts.push([key,new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(parseDateKey(key))])}}
 else for(let y=earliestYear();y<=Number(max.slice(0,4));y++)opts.push([y+'-01-01',String(y)]);
 p.innerHTML=opts.reverse().map(([key,label])=>'<option value="'+key+'">'+esc(label)+'</option>').join('');p.value=current;d.min=TRACKING_START_DATE;d.max=max;d.value=k<TRACKING_START_DATE?TRACKING_START_DATE:k>max?max:k;
 $('periodChoice87').hidden=v==='day';openModal('periodPickerModal87');
}
function applyPeriod87(){const v=uiState.currentView,key=$('periodSelect87').value;if(!isDateKey(key))return;closeModal('periodPickerModal87');choosePeriod86(v,key)}
function jumpDay87(){const key=$('periodDay87').value;if(!isDateKey(key)||key<TRACKING_START_DATE||key>todayKey())return;closeModal('periodPickerModal87');openTimesDate(key)}
function directPdf87(model){return shareReportPresentation(reportPresentation(model))}
function reportButton88(label){return '<button type="button" class="report-entry report88" onclick="openContextReport()"><span class="report-icon" aria-hidden="true"><svg class="icon" viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7zM14 3v5h4M10 12h5M10 16h5"/></svg></span><span><b>'+esc(label)+'</b><small>Voransicht und PDF-Ausgabe</small></span><span class="chev">›</span></button>'}
function overallResult88(){const r=rangeResult(TRACKING_START_DATE,todayKey()),years=[];for(let y=earliestYear();y<=Number(todayKey().slice(0,4));y++)years.push(yearResult(y));return {...r,years};}
function buildOverallReportModel(){const result=overallResult88();return {kind:'overall',title:'Gesamtarbeitszeitbericht',subtitle:formatDate(result.start)+' bis '+formatDate(result.cutoff),periodLabel:result.start+'_'+result.cutoff,result,issues:result.issues};}

/* V5.89 – common chart scale in native units; display only. */
function chartScale89(values,unit='minutes'){
 const vals=values.filter(v=>typeof v==='number'&&Number.isFinite(v)),low=Math.min(0,...vals),high=Math.max(0,...vals);
 const steps=unit==='days'?[.5,1,2,2.5,5,10,20,25,50,100]:[5,10,15,20,30,60,120,180,240,300,600,900,1200,1800,2400,3000,6000,9000,12000,18000,30000,60000,120000];
 const minStep=unit==='days'?.5:5,span=high-low||(unit==='days'?1:60);
 let step=steps.find(n=>n>=span/5)||Math.ceil(span/5/minStep)*minStep,min=Math.floor(low/step)*step,max=Math.ceil(high/step)*step;
 if(min===max)max=min+step*(unit==='days'?2:4);
 while((max-min)/step>6){step=steps.find(n=>n>step)||step*2;min=Math.floor(low/step)*step;max=Math.ceil(high/step)*step}
 return {min,max,step,ticks:Array.from({length:Math.round((max-min)/step)+1},(_,i)=>Number((max-i*step).toFixed(8)))};
}
function chartTick89(v){
 if(v===0)return '0';
 const abs=Math.abs(v);return (v<0?'−':'')+(abs%60===0?String(abs/60):formatDuration(abs,{signed:false}));
}
function chartGrid89(scale,left,right,top,bottom){
 const y=v=>top+(scale.max-v)/(scale.max-scale.min)*(bottom-top);
 return {y,svg:'<g class="chart-grid89">'+scale.ticks.map(v=>'<line x1="'+left+'" x2="'+right+'" y1="'+y(v)+'" y2="'+y(v)+'" class="'+(v===0?'chart-zero89':'chart-line89')+'"/><text x="'+(left-6)+'" y="'+(y(v)+3)+'" text-anchor="end">'+esc(chartTick89(v))+'</text>').join('')+'</g>'};
}
function periodChart89(items){
 const width=360,height=200,left=43,right=354,top=22,bottom=162,step=(right-left)/Math.max(items.length,1);
 const scale=chartScale89(items.map(i=>i.value)),g=chartGrid89(scale,left,right,top,bottom),zero=g.y(0),bar=Math.min(28,step*.54);
 return '<svg viewBox="0 0 '+width+' '+height+'" role="group" aria-label="Zeitdifferenzen in Stunden; Stunden:Minuten bei Teilstunden">'+g.svg+items.map((i,n)=>{
 const center=left+step*(n+.5),value=i.value,available=value!==null&&Number.isFinite(value),selected=uiState.periodPick===n,fill=value<0?(selected?'#a65350':'#caa4a0'):(selected?'#506e91':'#9db1c9');
 const valLabel=available?formatDuration(value)+' h':i.status||'Noch kein Ist-Wert',y=available?g.y(value):zero;
 const mark=!available?'':value===0?'<circle cx="'+center+'" cy="'+zero+'" r="2" fill="#758091"/>':'<rect x="'+(center-bar/2)+'" y="'+Math.min(y,zero)+'" width="'+bar+'" height="'+Math.abs(y-zero)+'" rx="2.5" fill="'+fill+'"/>';
 const label=available&&items.length<=7?'<text class="chart-value89" x="'+center+'" y="'+(value<0?y+12:y-6)+'" text-anchor="middle">'+esc(formatDuration(value))+'</text>':'';
 return '<g data-period-pick="'+n+'" tabindex="0" role="button" aria-pressed="'+selected+'" aria-label="'+esc(i.title+' '+valLabel)+'"><rect x="'+(center-step/2)+'" y="0" width="'+step+'" height="'+height+'" fill="transparent"/>'+mark+label+'<text class="'+(!available?'chart-future89':'chart-x89')+'" x="'+center+'" y="192" text-anchor="middle">'+esc(i.label)+'</text></g>';
 }).join('')+'</svg>';
}

/* V5.90 – explain and resolve report checks without altering time bookings. */
function issueReviewTitle90(kind){
 return ({'overnight-review':'Tageswechsel bestätigen',incomplete:'Unvollständige Buchung ergänzen',missing:'Fehlende Buchung ergänzen','absence-conflict':'Arbeitszeit und Abwesenheit prüfen','vacation-conflict':'Urlaub an arbeitsfreiem Tag prüfen'})[kind]||'Arbeitstag prüfen';
}
function issueReviewRows90(issues){
 if(!issues?.length)return '';
 return '<section class="issue-list90" aria-label="Offene Prüfhinweise"><h3>'+issues.length+(issues.length===1?' Prüfhinweis':' Prüfhinweise')+'</h3>'+issues.map(i=>'<button type="button" class="issue-row90" onclick="openIssueReview90(\''+esc(i.date)+'\',\''+esc(i.kind)+'\')"><span><b>'+esc(issueReviewTitle90(i.kind))+'</b><small>'+esc(formatDate(i.date,{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'}))+'</small></span><span aria-hidden="true">›</span></button>').join('')+'</section>';
}
function pendingOvernight90(k){
 if(!isDateKey(k)||k<TRACKING_START_DATE||k>todayKey()||!state.days[k])return null;
 const d=state.days[k],entries=d.entries||[],sig=timelineSignature86(entries),v=validateEntries(entries),calc=calculateDay(d);
 if(!timelineRolls86(entries)||d.overnightConfirmation86?.signature===sig)return null;
 const valid=v.complete&&v.plausible&&calc.plausible&&v.actual.at(-1)-v.actual[0]<=1440&&v.logged.at(-1)-v.logged[0]<=1440;
 return {d,entries,sig,v,calc,valid};
}
function openIssueReview90(k,kind){
 if(!isDateKey(k)||k<TRACKING_START_DATE)return;
 if(kind==='vacation-conflict'){openAbsenceEditorForDay(k,'day');return}
 if(kind!=='overnight-review'){openDayEditor(k);return}
 const p=pendingOvernight90(k);if(!p){showToast('Dieser Tageswechsel ist bereits geklärt.');refreshAllDerivedViews();return}
 uiState.overnightReview90={date:k,signature:p.sig};
 $('overnightContext90').textContent=formatContextDate(k);
 const dateAt=(timeline,i)=>timeline?formatDate(addDays(parseDateKey(k),Math.floor(timeline[i]/1440)),{day:'2-digit',month:'2-digit'}):'–';
 $('overnightFacts90').innerHTML='<div class="overnight-table90"><div><b>Buchung</b><b>Tatsächlich</b><b>Dokumentiert</b></div>'+p.entries.map((e,i)=>'<div><span>'+esc(e.type==='in'?'Kommen':'Gehen')+'</span><span><b>'+esc(e.actual)+'</b><small>'+esc(dateAt(p.v.actual,i))+'</small></span><span><b>'+esc(e.logged)+'</b><small>'+esc(dateAt(p.v.logged,i))+'</small></span></div>').join('')+'</div><div class="overnight-net90"><span>Nettoarbeitszeit</span><strong>'+formatDuration(p.calc.net,{signed:false})+' h</strong></div>';
 $('overnightExplanation90').textContent=p.valid?'Eine Buchung liegt nach Mitternacht. Gehören alle gezeigten Zeiten zum ausgewählten Arbeitstag? Bei Bestätigung bleiben Buchungen, Pausen und Saldo unverändert.':'Die Buchungsfolge ist zusätzlich unvollständig oder unplausibel. Bitte zuerst die Zeiten bearbeiten.';
 $('overnightConfirm90').disabled=!p.valid;$('overnightError90').hidden=true;
 openModal('overnightModal90');
}
function recordOvernightReview90(k,signature){
 const p=pendingOvernight90(k);
 if(!p||!p.valid||p.sig!==signature)return false;
 const candidate=clone(p.d);candidate.overnightConfirmation86={signature:p.sig,confirmedAt:new Date().toISOString()};
 // Existing atomic save path, including rollback on write failure. No edits to time or absence fields.
 return commitUxDay(k,candidate);
}
function confirmOvernightReview90(){
 const review=uiState.overnightReview90;if(!review)return;
 if(!recordOvernightReview90(review.date,review.signature)){
  const error=$('overnightError90');error.textContent='Bestätigung nicht gespeichert. Bitte Buchung erneut prüfen oder Gerätespeicher kontrollieren.';error.hidden=false;return;
 }
 uiState.overnightReview90=null;closeModal('overnightModal90');refreshAllDerivedViews();showToast('Tageswechsel bestätigt. Zeitkonto unverändert.');
}
function editOvernightReview90(){
 const k=uiState.overnightReview90?.date;if(!k)return;
 uiState.overnightReview90=null;closeModal('overnightModal90');openDayEditor(k);
}

function renderPeriod86(v,key){
 restoreWeekend88();const today=todayKey();if(key>today)key=today;if(key<TRACKING_START_DATE&&v!=='week')key=TRACKING_START_DATE;if(v==='week'&&key<dateKey(weekStart(TRACKING_START_DATE)))key=dateKey(weekStart(TRACKING_START_DATE));uiState.cursorDate=parseDateKey(key);
 if(v==='week'&&uiState.weekMonth){const w=dateKey(weekStart(key)),[yy,mm]=uiState.weekMonth.split('-').map(Number),last=dateKey(new Date(yy,mm,0,12));if(w>last||addDays(parseDateKey(w),6)<uiState.weekMonth+'-01')uiState.weekMonth=null}
 const d=parseDateKey(key),y=d.getFullYear(),m=d.getMonth(),mk=y+'-'+pad(m+1),fmt=k=>formatDate(k,{day:'2-digit',month:'2-digit'}),now=todayKey();
 let r,items=[],title,subtitle='',heading,previous,next;
 if(v==='week'){
  const w=dateKey(weekStart(key));r=weekReportResult(w,uiState.weekMonth||null);uiState.cursorDate=parseDateKey(w);
  title=isoWeekLabel(w);subtitle=fmt(uiState.weekMonth?r.start:r.calendarStart)+' – '+fmt(r.end)+(uiState.weekMonth?' · Monatsabschnitt':'');heading='Arbeitstage';
  const rangeDays=dateRange(uiState.weekMonth?r.start:r.calendarStart,r.end),force=weekHasWeekendData(weekStart(w))||rangeDays.every(k=>[0,6].includes(parseDateKey(k).getDay()));updateTimesWeekendControl(true,force);
  items=rangeDays.filter(k=>state.settings.showWeekends||force||![0,6].includes(parseDateKey(k).getDay())).map(k=>{const dr=dayResult(k),before=k<TRACKING_START_DATE,future=k>now,abs=concreteAbsenceStatus(dr.day),status=before?'Vor Erfassungsbeginn':future?(abs?'Geplant: '+abs:'Noch nicht begonnen'):dr.status+(dr.provisionalNet>0?' · vorläufig '+formatDuration(dr.provisionalNet,{signed:false}):'');return{key:k,label:formatDate(k,{weekday:'short'}),title:formatDate(k,{weekday:'short',day:'2-digit',month:'2-digit'}),status,value:before||future||!dr.calc.counted&&k===now?null:dr.metric.diff,net:before||future||!dr.calc.counted&&k===now?null:dr.metric.net,warning:!before&&!future&&dr.issues.length>0,action:before?null:future?(abs&&dayAbsenceCode(dr.day)!=='holiday'?"openAbsenceEditorForDay('"+k+"','day')":null):"openDayEditor('"+k+"')"}});
  previous=w>dateKey(weekStart(TRACKING_START_DATE))&&(!uiState.weekMonth||addDays(parseDateKey(w),-1)>=uiState.weekMonth+'-01');
  next=w<dateKey(weekStart(now))&&(!uiState.weekMonth||addDays(parseDateKey(w),7).slice(0,7)===uiState.weekMonth);
 }else if(v==='month'){
  r=monthResult(y,m);title=new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(d);heading='Arbeitswochen';subtitle=fmt(mk+'-01')+' – '+fmt(r.end);updateTimesWeekendControl(false);
  items=[];for(let k=dateKey(weekStart(mk+'-01'));k<=r.end;k=addDays(parseDateKey(k),7))items.push(weekReportResult(k,mk));items=items.map(w=>({key:w.calendarStart,label:isoWeekLabel(w.calendarStart).split(' / ')[0],title:isoWeekLabel(w.calendarStart).split(' / ')[0],status:(w.start===w.end?fmt(w.start):fmt(w.start)+' – '+fmt(w.end))+(w.start>now?' · Zukünftig':w.cutoff<w.end?' · bis '+fmt(w.cutoff):''),value:w.start>now?null:w.periodDelta,net:w.start>now?null:w.workedMinutes,warning:w.issues.length>0,action:w.start>now?null:"choosePeriod86('week','"+w.calendarStart+"','"+mk+"')"}));
  previous=mk>TRACKING_START_DATE.slice(0,7);next=mk<now.slice(0,7);
 }else{
  r=yearResult(y);title=String(y);subtitle='01.01. – 31.12.';heading='Arbeitsmonate';updateTimesWeekendControl(false);
  items=r.months.map(q=>({key:q.start,label:new Intl.DateTimeFormat('de-DE',{month:'short'}).format(parseDateKey(q.start)).replace('.',''),title:new Intl.DateTimeFormat('de-DE',{month:'long'}).format(parseDateKey(q.start)),status:q.start>now?'Zukünftig':q.end<TRACKING_START_DATE?'Vor Erfassungsbeginn':'Netto '+periodValue86(q.workedMinutes)+' · Soll '+periodValue86(q.targetMinutes),value:q.start>now||q.end<TRACKING_START_DATE?null:q.periodDelta,net:q.start>now||q.end<TRACKING_START_DATE?null:q.workedMinutes,warning:q.issues.length>0,action:q.start>now||q.end<TRACKING_START_DATE?null:"choosePeriod86('month','"+q.start+"')"}));
  previous=y>earliestYear();next=y<Number(now.slice(0,4));
 }
 const delta=v==='year'?r.annualDelta:r.periodDelta,chart=periodChart89(items);
 const selected=items[uiState.periodPick],details=selected?esc(selected.title)+' · '+(selected.value===null?esc(selected.status||'Noch kein Ist-Wert'):formatDuration(selected.value)+' h'):'';
 const rows=items.map((i,n)=>'<button type="button" class="period87-row'+(uiState.periodPick===n?' chosen':'')+'" '+(i.action?'onclick="'+i.action+'"':'disabled')+'><span class="period87-row-label"><b>'+esc(i.title)+'</b><small class="'+(i.warning?'warn86':'')+'">'+esc(i.status||'')+'</small></span><b class="'+(i.value<0?'red':i.value>0?'green':'neutral')+'">'+(i.value===null?'–':formatDuration(i.value)+' h')+'</b><span aria-hidden="true">›</span></button>').join('');
 const metrics=[['Nettoarbeitszeit',periodValue86(r.workedMinutes)],['Sollzeit',periodValue86(r.targetMinutes)],['Zeitkonto '+(r.cutoff===now?'Stichtag':v==='week'?'Ende':v==='month'?'Monatsende':'Jahresende'),formatDuration(r.closingBalance)]];
 const extra=[['Manuelle Pause',periodValue86(r.pauseMinutes)+' h'],['Zeitkonto am Anfang',formatDuration(r.openingBalance)+' h'],['Urlaub genommen',formatDayCount(r.vacationTaken)],['Urlaub geplant',formatDayCount(r.vacationPlanned)],['Krankheit',formatDayCount(r.sickDays)],['Zeitausgleich',formatDayCount(r.timeOffDays)],['Sonstige Abwesenheit',formatDayCount(r.otherAbsenceDays)],['Fehlende Tage',String(r.missingDays)],['Unvollständige Tage',String(r.incompleteDays)]];
 const warnings=r.issues||[];
 $('timesContent').innerHTML='<div class="period87-nav"><button onclick="movePeriod86(-1)" '+(previous?'':'disabled')+' aria-label="Vorheriger Zeitraum">‹</button><button type="button" class="period87-select" onclick="periodPicker87()"><b>'+esc(title)+' <span aria-hidden="true">⌄</span></b><small>'+esc(subtitle)+'</small></button><button onclick="movePeriod86(1)" '+(next?'':'disabled')+' aria-label="Nächster Zeitraum">›</button></div>'+(v==='week'&&uiState.weekMonth?'<div class="period86-links"><button onclick="choosePeriod86(\'month\',\''+uiState.weekMonth+'-01\')">‹ Zum Monat</button><button onclick="choosePeriod86(\'week\',\''+r.calendarStart+'\')">Ganze Woche</button></div>':'')+'<section class="period87-chart"><div class="period87-chart-head"><span>'+({week:'Tägliche',month:'Wöchentliche',year:'Monatliche'})[v]+' Zeitdifferenz (h)</span><b aria-live="polite">'+details+'</b></div>'+chart+'<div class="period87-saldo"><span>'+({week:uiState.weekMonth?'Abschnittssaldo':'Wochensaldo',month:'Monatssaldo',year:'Jahressaldo'})[v]+'</span><strong class="'+(delta<0?'red':delta>0?'green':'neutral')+'">'+formatDuration(delta)+' h</strong></div></section><div class="period87-metrics">'+metrics.map(([l,n],i)=>'<div><small>'+esc(l)+'</small><b class="'+(i===2?(r.closingBalance<0?'red':'green'):'')+'">'+esc(n)+' h</b></div>').join('')+'</div><details class="period87-more"><summary>Weitere Kennzahlen'+'<span class="warn86" id="periodAlertFlag87" hidden> · Hinweise</span></summary><div id="periodAlerts87"></div><dl>'+extra.map(([l,n])=>'<div><dt>'+esc(l)+'</dt><dd>'+esc(n)+'</dd></div>').join('')+'</dl>'+((r.plannedVacationDays||[]).length?'<h4>Geplanter Urlaub nach Stichtag</h4>'+r.plannedVacationDays.map(d=>'<button type="button" class="period87-extra-row" onclick="openAbsenceEditorForDay(\''+d.date+'\',\'day\')">'+esc(formatDate(d.date,{weekday:'short',day:'2-digit',month:'2-digit'}))+' · '+esc(formatDayCount(d.units))+' T. ›</button>').join(''):'')+'</details>'+issueReviewRows90(warnings)+reportButton88(({week:uiState.weekMonth?'Wochenabschnitt':'Wochenbericht',month:'Monatsbericht',year:'Jahresbericht'})[v])+'<h3 class="period87-heading">'+heading+' <small>'+items.length+'</small></h3><section class="period87-list">'+rows+'</section>';
 if(v==='week')$('timesContent').querySelector?.('.period87-heading')?.appendChild($('weekendRow88'));
 $('timesContent').querySelectorAll('[data-period-pick]').forEach(el=>{const pick=()=>{const expanded=$('timesContent').querySelector('.period87-more')?.open;uiState.periodPick=Number(el.dataset.periodPick);renderPeriod86(v,dateKey(uiState.cursorDate));syncPeriodAlerts87();const detail=$('timesContent').querySelector('.period87-more');if(detail&&expanded)detail.open=true};el.addEventListener('click',pick);el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick();$('timesContent').querySelector('[data-period-pick="'+uiState.periodPick+'"]')?.focus()}})});

}

function openChartPeriod(){
 const key=uiState.chartSelection?.key;if(!key)return;
 if(/^\d{4}-\d{2}$/.test(key))choosePeriod86('month',key+'-01');
 else if(/^\d{4}$/.test(key))choosePeriod86('year',key+'-01-01');
 document.querySelector('.app')?.scrollTo(0,0);
}
function openTimesDate(k){
 if(!isDateKey(k)||k<TRACKING_START_DATE||k>todayKey()){showToast('Bitte ein Datum im Erfassungszeitraum auswählen.');return}
 uiState.cursorDate=parseDateKey(k);uiState.currentView='day';uiState.weekMonth=null;uiState.monthDrill=null;uiState.yearDrill=null;uiState.monthParentYear=null;
 document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view==='day');b.setAttribute('aria-selected',String(b.dataset.view==='day'))});renderTimes();document.querySelector('.app')?.scrollTo(0,0);
}
function renderDayView(k){
restoreWeekend88();const today=todayKey();if(k>today)k=today;if(k<TRACKING_START_DATE)k=TRACKING_START_DATE;
uiState.cursorDate=parseDateKey(k);const d=dayObject(k),c=calculateDay(d),status=displayDayStatus86(d,c),entries=d.entries||[];
const statusClass=c.incomplete||c.missing||dayResult(k).issues.length?'warning':c.counted?'success':'';
const source=d.edited?'Nachträglich geändert':d.capturedAfterImport?'Lokale Erfassung':d.sourceYear?`Importierte Daten aus ${d.sourceYear}`:'Lokale Erfassung';
const rows=entries.length?entries.map((entry,index)=>`<tr><td>${index+1}</td><td>${entry.type==='in'?'Kommen':'Gehen'}</td><td class="num">${esc(entry.actual||'–')}</td><td class="num">${esc(entry.logged||'–')}</td><td><span class="booking-source">${esc(entrySource(d,entry))}</span></td></tr>`).join(''):`<tr><td colspan="5" class="empty">Für diesen Tag sind noch keine Zeiten erfasst.</td></tr>`;
let inNo=0,outNo=0;
const mobileRows=entries.length?`<div class="booking-compact-head"><span></span><span>Tatsächlich</span><span>Dokumentiert</span><span></span></div>${entries.map((entry,index)=>{const no=entry.type==='in'?++inNo:++outNo,label=entry.type==='in'?`Kommen ${no}`:`Gehen ${no}`;return `<div class="booking-compact-row ${entry.type}"><div class="booking-compact-label"><span class="booking-type-icon">${entry.type==='in'?SVG.in:SVG.out}</span><span><b>${label}</b><small>${esc(entrySource(d,entry))}</small></span></div><b class="booking-compact-time">${esc(entry.actual||'–')}</b><b class="booking-compact-time">${esc(entry.logged||'–')}</b><button type="button" class="edit-icon-btn" onclick="openSingleEntryEditor('${k}',${index})" aria-label="${label} bearbeiten">${SVG.edit}</button></div>`}).join('')}`:`<div class="empty-day-state"><b>Für diesen Tag sind noch keine Zeiten erfasst.</b><span>Nutze den Plus-Button oder eine der direkten Aktionen.</span><div><button type="button" onclick="openFullDayForDate('${k}')">Vollständigen Tag bearbeiten</button><button type="button" onclick="openAbsenceTypePicker('${k}')">Abwesenheit eintragen</button></div></div>`;
const groupCount=d.absenceGroupId?absenceGroupDays(d.absenceGroupId).length:1;
const reviewIssue=workdayIssueForDate(k,{includeReviewed:true});
const reviewStatus=d.workdayIssueReview&&reviewIssue?.reviewed?`<div class="detail-row review-status-row"><span>Prüfstatus</span><b class="review-status-chip">Geprüft</b></div><div class="review-status-meta">Minusstunden bestätigt am ${esc(new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(d.workdayIssueReview.reviewedAt)))}</div>`:'';
const reviewCard=issueReviewRows90(dayResult(k).issues);
const absenceCard=d.absence?`<div class="card detail-list absence-detail-card"><div class="detail-row"><span>Abwesenheit</span><b>${esc(d.absence)}</b></div><div class="detail-row"><span>Umfang</span><b>${absenceDuration(d)==='half'?'Halber Tag':'Ganzer Tag'}</b></div><div class="detail-row"><span>Sollzeit an diesem Tag</span><b class="absence-credit">${formatDuration(targetMinutesForDate(d.date,d),{signed:false})}</b></div>${reviewStatus}<div class="detail-row"><span>Notiz</span><div class="value">${esc(d.absenceNote||'–')}</div></div><div class="absence-actions-inline"><button type="button" onclick="openAbsenceEditorForDay('${k}','day')">Diesen Tag bearbeiten</button>${groupCount>1?`<button type="button" onclick="openAbsenceEditorForDay('${k}','group')">Zeitraum bearbeiten</button>`:''}<button type="button" class="danger" onclick="deleteAbsenceForDay('${k}','day')">Diesen Tag löschen</button>${groupCount>1?`<button type="button" class="danger" onclick="deleteAbsenceForDay('${k}','group')">Zeitraum löschen</button>`:''}</div></div>`:'';
const diffClass=c.diff<0?'red':c.diff>0?'green':'neutral';
const balance=balanceThrough(k),balanceClass=balance<0?'red':balance>0?'green':'neutral';
$('timesContent').innerHTML=`
<div class="date-nav date-nav-prominent day-date-nav"><button type="button" onclick="changeDay(-1)" aria-label="Vorheriger Tag">‹</button><label class="day-date-center" for="dayPicker"><span class="day-date-label">${formatDate(k,{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'})}${k===today?'<small>Heute</small>':''}</span><input type="date" id="dayPicker" value="${k}" min="${TRACKING_START_DATE}" max="${today}" aria-label="Datum auswählen"></label><button type="button" onclick="changeDay(1)" aria-label="Nächster Tag" ${k===today?'disabled':''}>›</button></div>
<div class="card day-summary compact-day-summary">
<div class="day-summary-top"><div class="day-meta">${esc(source)}</div><span class="badge ${statusClass}">${esc(status)}</span></div>
<div class="balance-hero"><span>${c.counted?'Tagessaldo':'Noch nicht verrechnet'}</span><strong class="${diffClass}">${c.counted?formatDuration(c.diff):'–'}</strong></div>
<div class="metric-grid"><div class="metric"><span>Brutto</span><b>${formatDuration(c.gross,{signed:false})}</b></div><div class="metric"><span>${c.counted?'Netto':'Netto vorläufig'}</span><b>${formatDuration(c.counted?c.net:c.plausible?Math.max(0,c.gross-c.enteredPause):0,{signed:false})}</b></div><div class="metric"><span>${c.counted?'Soll':'Plan-Soll'}</span><b>${formatDuration(c.target,{signed:false})}</b></div><div class="metric metric-balance"><span>Zeitkonto</span><b class="${balanceClass}">${formatDuration(balance)}</b></div></div>
</div>
${absenceCard}
${reviewCard}
<div class="card booking-card compact-booking-card"><h3 class="booking-section-title">Buchungen</h3><div class="booking-table-wrap table-scroll"><table class="booking-table"><thead><tr><th>Nr.</th><th>Art</th><th class="num">Tatsächlich</th><th class="num">Dokumentiert</th><th>Herkunft</th></tr></thead><tbody>${rows}</tbody></table></div><div class="booking-mobile-list">${mobileRows}</div></div>
<div class="card day-additional" role="button" tabindex="0" onclick="openDayEditor('${k}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openDayEditor('${k}')}" aria-label="Zusätzliche Angaben bearbeiten">
<h3>Zusätzliche Angaben</h3>
<div class="additional-row"><span class="additional-icon pause">${SVG.pause}</span><b>Manuelle Pause</b><span class="additional-value">${Number(d.pauseMinutes)||0} Min.</span></div>
${normalizeNoteText(d.note)?`<button type="button" class="additional-row additional-row-button" onclick="event.stopPropagation();openCommentEditor('${k}','direct')" aria-label="Kommentar anzeigen und bearbeiten"><span class="additional-icon note">${SVG.note||SVG.edit}</span><b>Kommentar</b><span class="additional-value comment">${esc(notePreview(d.note,92))}</span></button>`:''}
</div>`;
$('dayPicker').addEventListener('change',event=>{const selected=event.target.value>today?today:event.target.value;uiState.cursorDate=parseDateKey(selected);renderDayView(selected)});
updateTimesWeekendControl(false);updateDayQuickButton();renderTimesContext();
}
function changeDay(n){
const today=todayKey();if(n>0&&dateKey(uiState.cursorDate)>=today)return;
do{uiState.cursorDate.setDate(uiState.cursorDate.getDate()+n)}while(!state.settings.showWeekends&&[0,6].includes(uiState.cursorDate.getDay())&&!hasMeaningfulData(state.days[dateKey(uiState.cursorDate)]));
if(dateKey(uiState.cursorDate)>today)uiState.cursorDate=parseDateKey(today);if(dateKey(uiState.cursorDate)<TRACKING_START_DATE)uiState.cursorDate=parseDateKey(TRACKING_START_DATE);
renderDayView(dateKey(uiState.cursorDate));
}
function weekStart(k){const d=parseDateKey(k),day=d.getDay()||7;d.setDate(d.getDate()-day+1);return d}
function weekHasWeekendData(start){for(let i=5;i<7;i++){const d=new Date(start);d.setDate(start.getDate()+i);if(hasMeaningfulData(dayObject(dateKey(d))))return true}return false}

function changeWeek(n){const currentStart=weekStart(todayKey()),base=weekStart(dateKey(uiState.cursorDate));if(n>0&&base>=currentStart)return;base.setDate(base.getDate()+n*7);if(base>currentStart)base=currentStart;if(dateKey(base)<dateKey(weekStart(TRACKING_START_DATE)))return;uiState.cursorDate=base;renderWeekView(dateKey(base))}
function monthSummary(y,m){
const key=`${y}-${pad(m+1)}`,calendarStart=`${key}-01`,calendarEnd=dateKey(new Date(y,m+1,0,12)),today=todayKey(),cutoff=endMin(calendarEnd,today),start=calendarStart<TRACKING_START_DATE?TRACKING_START_DATE:calendarStart,sum=aggregateLedgerRange86(start,cutoff);
sum.days=cutoff>=start?calendarRecords(start,cutoff):[];sum.opening=balanceBefore(calendarStart);sum.closing=sum.opening+sum.diff;sum.cutoff=cutoff;sum.calendarEnd=calendarEnd;return sum;
}
function endMin(a,b){return a<b?a:b}
function yearSummary(y){
const sum={...emptyMetric(),days:[]},monthly=[],firstMonth=y===Number(TRACKING_START_DATE.slice(0,4))?Number(TRACKING_START_DATE.slice(5,7))-1:0,maxMonth=y===Number(todayKey().slice(0,4))?Number(todayKey().slice(5,7))-1:11;
for(let m=firstMonth;m<=maxMonth;m++){const ms=monthSummary(y,m);monthly.push(ms);addMetric(sum,ms);sum.days.push(...ms.days)}
sum.opening=balanceBefore(`${y}-01-01`);sum.closing=sum.opening+sum.diff;sum.cutoff=monthly.at(-1)?.cutoff||`${y}-01-01`;sum.months=monthly;return sum;
}

function earliestYear(){return Number(TRACKING_START_DATE.slice(0,4))}

/* V5.73: zentrale Ergebnisobjekte – einzige fachliche Quelle für Anzeige, Auswertung, Bericht, Grafik und PDF. */
function reportIssueForDayResult(result){
const d=result.day,c=result.calc,issues=[],review=workdayIssueForDate(result.date,{includeReviewed:true});
if(c.incomplete&&!review?.reviewed)issues.push({date:result.date,kind:'incomplete',label:'Unvollständige Buchung'});
if((c.missing||review?.kind==='missing')&&!review?.reviewed)issues.push({date:result.date,kind:'missing',label:'Notwendige Zeitbuchung fehlt'});
if(d.absence&&(d.entries||[]).length&&absenceDuration(d)==='full'&&dayAbsenceCode(d)!=='holiday')issues.push({date:result.date,kind:'absence-conflict',label:'Abwesenheit und Arbeitszeit gleichzeitig erfasst; Saldo prüfen'});
if(dayAbsenceCode(d)==='vacation'&&scheduledTargetMinutes(result.date)===0)issues.push({date:result.date,kind:'vacation-conflict',label:'Urlaub an arbeitsfreiem Tag; prüfen'});
const es=d.entries||[];if(timelineRolls86(es)&&d.overnightConfirmation86?.signature!==timelineSignature86(es))issues.push({date:result.date,kind:'overnight-review',label:'Tageswechsel in Buchungsfolge; Datumszuordnung prüfen'});
return issues;
}
function displayDayStatus86(d,c=calculateDay(d)){
 const abs=concreteAbsenceStatus(d),entries=d.entries||[],review=workdayIssueForDate(d.date,{includeReviewed:true});
 if(d.date>todayKey())return abs?'Geplant: '+abs:'Zukünftig';
 if(review?.reviewed)return 'Geprüft · '+(abs||review.status);
 if(c.missing)return (abs?abs+' · ':'')+'Buchung fehlt';
 if(c.incomplete)return (abs?abs+' · ':'')+(d.date===todayKey()&&entries.at(-1)?.type==='in'?'Laufend / vorläufig':'Buchung prüfen · vorläufig');
 if(d.date===todayKey()&&!c.counted)return (abs?abs+' · ':'')+'Noch nicht verrechnet';
 if(abs)return entries.length?abs+' + Arbeitszeit':abs;
 return !entries.length&&scheduledTargetMinutes(d.date)===0?'Arbeitsfrei':dayStatus(d);
}
function dayResult(k){
const day=dayObject(k),calc=calculateDay(day),metric=metricForDay(day),code=dayAbsenceCode(day),entries=(day.entries||[]).map((entry,index)=>({index,type:entry.type,actual:entry.actual||'',logged:entry.logged||'',source:entrySource(day,entry)}));
const result={kind:'day',date:k,day,calc,metric,balance:balanceThrough(k),status:displayDayStatus86(day,calc),entries,absenceCode:code,absenceLabel:code?absenceLabel(code):'',absenceDuration:day.absence?absenceDuration(day):null,note:day.note||'',absenceNote:day.absenceNote||'',reviewLabel:workdayIssueForDate(k,{includeReviewed:true})?.reviewed?(day.workdayIssueReview?.label||''):''};
result.issues=reportIssueForDayResult(result);result.bookedPause=validateEntries(day.entries||[]).plausible?derivedBookingPauseMinutes(day.entries||[]):0;result.provisionalNet=calc.incomplete&&calc.plausible?Math.max(0,calc.gross-calc.enteredPause):null;return result;
}
function reportIssuesForRange(start,end){
const cutoff=endMin(end,todayKey()),actualStart=start<TRACKING_START_DATE?TRACKING_START_DATE:start,issues=[];if(cutoff<actualStart)return issues;
for(const k of dateRange(actualStart,cutoff))issues.push(...dayResult(k).issues);return issues;
}
function vacationResultForYear(year){
const q=vacationMetricsForYear(year),guard=vacationGuardStatus(year,q);return{kind:'vacation',year,...q,guard};
}
function monthResult(y,m,vacationYear=null){
const summary=monthSummary(y,m);vacationYear=vacationYear||vacationResultForYear(y),vacation=vacationYear.months[m]||{month:m,taken:0,planned:0,total:0},start=`${y}-${pad(m+1)}-01`,end=dateKey(new Date(y,m+1,0,12));
const plannedVacationDays=vacationYear.records.flatMap(record=>record.days).filter(d=>d.date>=start&&d.date<=end&&d.date>todayKey()).map(d=>({date:d.date,units:absenceFraction(d),quota:vacationQuotaLabel(vacationQuotaSourceForDay(d,y),y),note:d.absenceNote||''}));
return{...summary,plannedVacationDays,kind:'month',year:y,month:m,start,end,cutoff:summary.cutoff,openingBalance:summary.opening,targetMinutes:summary.target,workedMinutes:summary.net,pauseMinutes:summary.pause,periodDelta:summary.diff,closingBalance:summary.closing,vacationTaken:vacation.taken,vacationPlanned:vacation.planned,vacationTotal:vacation.total,sickDays:summary.sick,timeOffDays:summary.timeOff||0,otherAbsenceDays:summary.other,incompleteDays:summary.incomplete,missingDays:summary.missing,days:summary.days.map(d=>dayResult(d.date)),issues:reportIssuesForRange(start,summary.cutoff),summary};
}
function yearResult(y){
const summary=yearSummary(y),vacation=vacationResultForYear(y),months=Array.from({length:12},(_,m)=>monthResult(y,m,vacation));
return{...summary,kind:'year',year:y,start:`${y}-01-01`,end:`${y}-12-31`,cutoff:summary.cutoff,openingBalance:summary.opening,targetMinutes:summary.target,workedMinutes:summary.net,pauseMinutes:summary.pause,annualDelta:summary.diff,closingBalance:summary.closing,vacationEntitlement:vacation.ent.days,vacationCarryover:vacation.ent.carryover,vacationAvailable:vacation.total,vacationTaken:vacation.taken,vacationPlanned:vacation.planned,vacationUsed:vacation.used,vacationRemaining:vacation.totalRemaining,vacationUnavailable:vacation.unavailableCarry||0,sickDays:summary.sick,timeOffDays:summary.timeOff||0,otherAbsenceDays:summary.other,incompleteDays:summary.incomplete,missingDays:summary.missing,months,issues:reportIssuesForRange(`${y}-01-01`,summary.cutoff),summary,vacation};
}
function rangeResult(from,to){
 const cutoff=todayKey(),start=from<TRACKING_START_DATE?TRACKING_START_DATE:from,end=endMin(to,cutoff),sum=aggregateLedgerRange86(start,end);
 const days=end>=start?dateRange(start,end).map(dayResult):[];
 const openingBalance=balanceBefore(start),closingBalance=end>=start?balanceThrough(end):openingBalance;
 const plannedVacationDays=dateRange(start>cutoff?start:addDays(parseDateKey(cutoff),1),to).filter(k=>dayAbsenceCode(dayObject(k))==='vacation').map(k=>({date:k,units:absenceFraction(dayObject(k)),quota:vacationQuotaLabel(vacationQuotaSourceForDay(dayObject(k),Number(k.slice(0,4))),Number(k.slice(0,4))),note:dayObject(k).absenceNote||''}));
 return{start,end:to,cutoff:end,days,openingBalance,closingBalance,targetMinutes:sum.target,workedMinutes:sum.net,pauseMinutes:sum.pause,periodDelta:sum.diff,vacationTaken:sum.vacation,vacationPlanned:plannedVacationDays.reduce((n,d)=>n+d.units,0),plannedVacationDays,sickDays:sum.sick,timeOffDays:sum.timeOff,otherAbsenceDays:sum.other,incompleteDays:sum.incomplete,missingDays:sum.missing,issues:[...days.flatMap(d=>d.issues),...plannedVacationDays.filter(d=>scheduledTargetMinutes(d.date)===0).map(d=>({date:d.date,kind:'vacation-conflict',label:'Geplanter Urlaub an arbeitsfreiem Tag; prüfen'}))]};
}
function weekReportResult(key,monthKey=null){
 const calendarStart=dateKey(weekStart(key)),calendarEnd=addDays(parseDateKey(calendarStart),6);
 let from=calendarStart,to=calendarEnd;
 if(monthKey){const [y,m]=monthKey.split('-').map(Number),first=monthKey+'-01',last=dateKey(new Date(y,m,0,12));from=from>first?from:first;to=to<last?to:last;if(from>to)throw Error('Kalenderwoche liegt außerhalb des Monats.')}
 return{...rangeResult(from,to),calendarStart,calendarEnd,monthKey};
}
function monthWeekResults(y,m){
 const first=y+'-'+pad(m+1)+'-01',last=dateKey(new Date(y,m+1,0,12)),rows=[];
 for(let k=dateKey(weekStart(first));k<=last;k=addDays(parseDateKey(k),7)){
 const r=weekReportResult(k,first.slice(0,7));if(r.start<=r.cutoff)rows.push(r);
 }return rows;
}
function isoWeekLabel(key){const d=parseDateKey(key);d.setDate(d.getDate()+3);const y=d.getFullYear(),first=weekStart(y+'-01-04'),th=weekStart(dateKey(d));return 'KW '+pad(1+Math.round((Date.UTC(th.getFullYear(),th.getMonth(),th.getDate())-Date.UTC(first.getFullYear(),first.getMonth(),first.getDate()))/604800000))+' / '+y}

function buildWeekReportModel(key,monthKey=null){const result=weekReportResult(key,monthKey),fmt=k=>formatDate(k,{day:'2-digit',month:'2-digit',year:'numeric'});return{kind:'week',title:(monthKey?'Wochenabschnitt ':'Wochenbericht ')+isoWeekLabel(result.calendarStart),subtitle:fmt(result.start)+' bis '+fmt(result.cutoff)+(monthKey?' · Monatsabschnitt':''),periodLabel:result.start+'_'+result.cutoff,result,issues:result.issues}}
function buildDayReportModel(k){const result=dayResult(k);return{kind:'day',title:`Tagesbericht ${formatDate(k,{day:'2-digit',month:'2-digit',year:'numeric'})}`,subtitle:formatDate(k),periodLabel:formatDate(k,{day:'2-digit',month:'2-digit',year:'numeric'}),result,issues:result.issues}}
function buildMonthReportModel(y,m){const result=monthResult(y,m),title=new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(new Date(y,m,1));return{kind:'month',title:`Monatsbericht ${title}`,subtitle:`${formatDate(result.start,{day:'2-digit',month:'2-digit',year:'numeric'})} bis ${formatDate(result.cutoff,{day:'2-digit',month:'2-digit',year:'numeric'})}`,periodLabel:`${formatDate(result.start,{day:'2-digit',month:'2-digit',year:'numeric'})}–${formatDate(result.cutoff,{day:'2-digit',month:'2-digit',year:'numeric'})}`,result,issues:result.issues}}
function buildYearReportModel(y){const result=yearResult(y),start=result.start<TRACKING_START_DATE?TRACKING_START_DATE:result.start,fmt=k=>formatDate(k,{day:'2-digit',month:'2-digit',year:'numeric'});return{kind:'year',title:`Jahresbericht ${y}`,subtitle:fmt(start)+' bis '+fmt(result.cutoff),periodLabel:String(y),result,issues:result.issues}}
function buildVacationReportModel(year){const result=vacationResultForYear(year),rows=result.records.map(r=>({period:vacationRecordLabel(r),status:r.status==='planned'?'Geplant':r.status==='taken'?'Genommen':'Teilweise',days:r.units,quota:vacationRecordQuotaLabel(r,year),note:r.note||''}));return{kind:'vacation',title:`Urlaubsbericht ${year}`,subtitle:`Kalenderjahr ${year}`,periodLabel:String(year),result,rows,issues:result.guard.ok?[]:result.guard.issues.map(label=>({kind:'vacation',label}))}}
function reportIssuesHtml(issues){if(!issues?.length)return'';return`<section class="report-checks"><h3>Prüfhinweise</h3>${issues.slice(0,12).map(issue=>`<div><b>${issue.date?formatDate(issue.date,{day:'2-digit',month:'2-digit',year:'numeric'})+' · ':''}${esc(issue.label||String(issue))}</b></div>`).join('')}${issues.length>12?`<div>+ ${issues.length-12} weitere Auffälligkeit(en)</div>`:''}</section>`}
function sameReportNumber(a,b){return Number(a||0)===Number(b||0)}
function runReportConsistencyTests(){
const failures=[],years=[];
for(let y=Number(TRACKING_START_DATE.slice(0,4));y<=new Date().getFullYear();y++){
 const yr=yearResult(y),ym=buildYearReportModel(y).result;let ok=true;
 const fail=msg=>{ok=false;failures.push(`${y}: ${msg}`)};
 if(!sameReportNumber(yr.openingBalance+yr.annualDelta,yr.closingBalance))fail('Jahresendstand != Anfang + Veränderung');
 if(!sameReportNumber(yr.months.reduce((n,m)=>n+m.periodDelta,0),yr.annualDelta))fail('Summe Monatsveränderungen != Jahresveränderung');
 for(let m=0;m<11;m++)if(!sameReportNumber(yr.months[m].closingBalance,yr.months[m+1].openingBalance))fail(`Monatskette ${m+1}/${m+2} unterbrochen`);
 for(const mr of yr.months)if(!sameReportNumber(mr.openingBalance+mr.periodDelta,mr.closingBalance))fail(`Monatsidentität ${mr.month+1} fehlerhaft`);
 if(!sameReportNumber(yr.vacationAvailable,yr.vacationEntitlement+yr.vacationCarryover))fail('Urlaub verfügbar != Anspruch + Übertrag');
 if(!sameReportNumber(yr.vacationRemaining,yr.vacationAvailable-yr.vacationTaken-yr.vacationPlanned-(yr.vacationUnavailable||0)))fail('Urlaub verbleibend fehlerhaft');
 for(const key of ['openingBalance','targetMinutes','workedMinutes','pauseMinutes','annualDelta','closingBalance','vacationTaken','vacationPlanned','vacationRemaining'])if(!sameReportNumber(yr[key],ym[key]))fail(`Report-Model weicht bei ${key} ab`);
 const centralDays=yr.months.flatMap(m=>m.days);for(const dr of centralDays){const model=buildDayReportModel(dr.date).result;if(!sameReportNumber(dr.calc.net,model.calc.net)||!sameReportNumber(dr.calc.target,model.calc.target)||!sameReportNumber(dr.calc.diff,model.calc.diff)||!sameReportNumber(dr.balance,model.balance)){fail(`Tagesmodell ${dr.date} weicht ab`);break}}
 years.push({year:y,ok,openingBalance:yr.openingBalance,annualDelta:yr.annualDelta,closingBalance:yr.closingBalance,targetMinutes:yr.targetMinutes,workedMinutes:yr.workedMinutes,vacationTaken:yr.vacationTaken,vacationPlanned:yr.vacationPlanned,vacationRemaining:yr.vacationRemaining});
}
const regression2025=yearResult(2025),sep1=dayResult('2025-09-01');if(!sep1.calc.counted)failures.push('2025: 01.09.2025 wird nicht in zentraler Tagesberechnung berücksichtigt');
return{version:APP_VERSION,ok:failures.length===0,generatedAt:new Date().toISOString(),years,regression2025:{openingBalance:regression2025.openingBalance,annualDelta:regression2025.annualDelta,closingBalance:regression2025.closingBalance,targetMinutes:regression2025.targetMinutes,workedMinutes:regression2025.workedMinutes,vacationTaken:regression2025.vacationTaken,sep1Included:sep1.calc.counted,sep1Delta:sep1.calc.diff},failures};
}

function renderMonthOverview(){
uiState.monthDrill=null;uiState.monthParentYear=null;const now=new Date(),items=[];
for(let y=now.getFullYear();y>=earliestYear();y--){const maxM=y===now.getFullYear()?now.getMonth():11,minM=y===Number(TRACKING_START_DATE.slice(0,4))?Number(TRACKING_START_DATE.slice(5,7))-1:0;for(let m=maxM;m>=minM;m--)items.push({y,m})}
$('timesContent').innerHTML=`<div class="period-list">${items.map(({y,m})=>{const s=monthResult(y,m),name=new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(new Date(y,m,1)),running=s.cutoff<s.calendarEnd;return `<article class="period-card"><button type="button" onclick="openMonthDetail(${y},${m})"><div class="period-top"><div><h3>${esc(name)}</h3><div class="muted" style="font-size:12px;margin-top:3px">${running?'Stichtag '+formatDate(s.cutoff,{day:'2-digit',month:'2-digit',year:'numeric'}):'Abgeschlossener Monat'}</div></div><div class="period-balance"><span>Monatsdifferenz</span><strong class="${s.diff<0?'red':'green'}">${formatDuration(s.diff)}</strong></div></div><div class="metric-lines"><div class="metric-line"><span>Übertrag aus Vormonat</span><b>${formatDuration(s.opening)}</b></div><div class="metric-line"><span>${running?'Zeitkonto zum Stichtag':'Zeitkonto Monatsende'}</span><b class="${s.closing<0?'red':'green'}">${formatDuration(s.closing)}</b></div><div class="metric-line"><span>Soll / Netto / Pause</span><b>${formatDuration(s.target,{signed:false})} / ${formatDuration(s.net,{signed:false})} / ${formatDuration(s.pause,{signed:false})}</b></div><div class="metric-line"><span>Urlaub / Krankheit / Zeitausgleich / Sonstige</span><b>${formatDayCount(s.vacation)} / ${formatDayCount(s.sick)} / ${formatDayCount(s.timeOff||0)} / ${formatDayCount(s.other)}</b></div><div class="metric-line"><span>Unvollständige Tage</span><b>${s.incomplete}</b></div></div></button></article>`}).join('')}</div>`;
}
function openMonthDetail(y,m,parent=null){
 const first=`${y}-${pad(m+1)}-01`;if(first>todayKey()||first.slice(0,7)<TRACKING_START_DATE.slice(0,7))return;
 uiState.currentView='month';uiState.monthDrill={y,m};uiState.monthParentYear=parent;uiState.yearDrill=null;uiState.cursorDate=parseDateKey(first<TRACKING_START_DATE?TRACKING_START_DATE:first);document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view==='month'));updateTimesWeekendControl(false);
 const s=monthResult(y,m),name=new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(new Date(y,m,1));
 const tiles=reportTiles([['Nettoarbeitszeit',formatDuration(s.workedMinutes,{signed:false})],['Sollzeit',formatDuration(s.targetMinutes,{signed:false})],['Pausen',formatDuration(s.pauseMinutes,{signed:false})],['Monatsdifferenz',formatDuration(s.periodDelta)],['Anfangssaldo',formatDuration(s.openingBalance)],['Zeitkonto',formatDuration(s.closingBalance)]]);
 const cards=s.days.slice().reverse().map(dr=>{const d=dr.day,c=dr.calc,ins=dr.entries.filter(e=>e.type==='in').map(e=>e.logged).join(', ')||'–',outs=dr.entries.filter(e=>e.type==='out').map(e=>e.logged).join(', ')||'–';
 return `<article class="card mobile-day-record"><button type="button" class="mobile-day-open" onclick="openDayEditor('${dr.date}')"><span><b>${esc(formatDate(dr.date,{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'}))}</b><small>${esc(dr.status)}${d.absence?' · '+esc(d.absence):''}</small></span><strong class="${c.diff<0?'red':c.diff>0?'green':'neutral'}">${formatDuration(c.diff)}</strong><span aria-hidden="true">›</span></button><div class="mobile-day-facts">${[['Kommen',ins],['Gehen',outs],['Pause (man.)',(Number(d.pauseMinutes)||0)+' Min.'],['Netto',formatDuration(c.net,{signed:false})],['Soll',formatDuration(c.target,{signed:false})],['Zeitkonto',formatDuration(dr.balance)]].map(([label,value])=>`<div><span>${esc(label)}</span><b>${esc(value)}</b></div>`).join('')}</div>${d.note||d.absenceNote?`<p class="mobile-day-note">${esc([d.note,d.absenceNote].filter(Boolean).join(' · '))}</p>`:''}</article>`}).join('');
 $('timesContent').innerHTML=`<div class="back-row"><button type="button" onclick="${parent?'openYearDetail('+parent+')':'renderMonthOverview();renderTimesContext()'}">‹ ${parent?'Zum Jahr':'Alle Monate'}</button><b>${esc(name)}</b></div><div class="report-tiles">${tiles}</div><h3 class="mobile-report-heading">Tagesübersicht</h3>${cards||'<div class="card">Keine relevanten Tagesdaten</div>'}<button type="button" class="secondary-btn" onclick="monthReport(${y},${m})">Monatsbericht und PDF</button>`;
 renderTimesContext();updateDayQuickButton();
}
function renderYearOverview(){
uiState.yearDrill=null;const now=new Date(),years=[];for(let y=now.getFullYear();y>=earliestYear();y--)years.push(y);
$('timesContent').innerHTML=`<div class="period-list">${years.map(y=>{const s=yearResult(y),imported=y<now.getFullYear()?'Geprüftes / archiviertes Jahr':'Aktueller Stand';return `<article class="period-card"><button type="button" onclick="openYearDetail(${y})"><div class="period-top"><div><h3>${y}</h3><div class="muted" style="font-size:12px;margin-top:3px">${imported}</div></div><div class="period-balance"><span>Jahresveränderung</span><strong class="${s.diff<0?'red':'green'}">${formatDuration(s.diff)}</strong></div></div><div class="metric-lines"><div class="metric-line"><span>Übertrag aus dem Vorjahr</span><b>${formatDuration(s.opening)}</b></div><div class="metric-line"><span>Zeitkonto ${y===now.getFullYear()?'zum Stichtag':'Jahresende'}</span><b class="${s.closing<0?'red':'green'}">${formatDuration(s.closing)}</b></div><div class="metric-line"><span>Soll / Netto / Pause</span><b>${formatDuration(s.target,{signed:false})} / ${formatDuration(s.net,{signed:false})} / ${formatDuration(s.pause,{signed:false})}</b></div><div class="metric-line"><span>Urlaub / Krankheit / Zeitausgleich / Sonstige</span><b>${formatDayCount(s.vacation)} / ${formatDayCount(s.sick)} / ${formatDayCount(s.timeOff||0)} / ${formatDayCount(s.other)}</b></div></div></button></article>`}).join('')}</div>`;
}
function openYearDetail(y){
if(y<earliestYear()||y>new Date().getFullYear())return;uiState.currentView='year';uiState.yearDrill=y;uiState.monthDrill=null;uiState.monthParentYear=null;uiState.cursorDate=parseDateKey(y===earliestYear()?TRACKING_START_DATE:y+'-01-01');document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view==='year'));updateTimesWeekendControl(false);const cards=[];for(let m=11;m>=0;m--){if(y===new Date().getFullYear()&&m>new Date().getMonth()||y===earliestYear()&&m<Number(TRACKING_START_DATE.slice(5,7))-1)continue;const s=monthResult(y,m),running=s.cutoff<s.calendarEnd;cards.push(`<article class="period-card"><button type="button" onclick="openMonthDetail(${y},${m},${y})"><div class="period-top"><h3>${new Intl.DateTimeFormat('de-DE',{month:'long'}).format(new Date(y,m,1))}</h3><div class="period-balance"><span>Monatsdifferenz</span><strong class="${s.diff<0?'red':'green'}">${formatDuration(s.diff)}</strong></div></div><div class="metric-lines"><div class="metric-line"><span>${running?'Zeitkonto zum Stichtag':'Zeitkonto Monatsende'}</span><b>${formatDuration(s.closing)}</b></div><div class="metric-line"><span>Netto / Soll</span><b>${formatDuration(s.net,{signed:false})} / ${formatDuration(s.target,{signed:false})}</b></div></div></button></article>`)}
$('timesContent').innerHTML=`<div class="back-row"><button type="button" onclick="renderYearOverview();renderTimesContext()">‹ Alle Jahre</button><b>${y}</b></div><div class="period-list">${cards.join('')}</div><button type="button" class="secondary-btn" onclick="yearReport(${y})">Jahresbericht öffnen</button>`;renderTimesContext();updateDayQuickButton();
}
function openSingleEntryEditor(k,index){
const d=dayObject(k),entry=(d.entries||[])[index];if(!entry)return;
uiState.singleEntryDate=k;uiState.singleEntryIndex=index;$('singleEntryType').value=entry.type;$('singleEntryActual').value=entry.actual||'';$('singleEntryLogged').value=entry.logged||'';$('entryModalTitle').textContent=`${entry.type==='in'?'Kommen':'Gehen'} bearbeiten`;$('entryContextDate').textContent=`${entry.type==='in'?'Kommen':'Gehen'} für ${formatContextDate(k)}`;openModal('entryModal');
}
function saveSingleEntry(){
if(uiState.singleEntryDate===null||uiState.singleEntryIndex<0)return;
const actual=$('singleEntryActual').value,type=$('singleEntryType').value,logged=roundLogged(actual,type);
if(!isClock(actual)||!isClock(logged)){alert('Bitte beide Uhrzeiten vollständig eingeben.');return}
if(uiState.singleEntryDate===todayKey()&&minutes(actual)>minutes(hm())){alert('Zukünftige Arbeitszeitbuchungen sind nicht zulässig.');return}
const d=clone(dayObject(uiState.singleEntryDate)),entries=clone(d.entries||[]),old=entries[uiState.singleEntryIndex];if(!old)return;
if(old.type===type&&old.actual===actual){closeModal('entryModal');return}
entries[uiState.singleEntryIndex]={...old,type,actual,logged,source:'manual',edited:true,editedAt:new Date().toISOString()};
const validation=validateEntries(entries);if(!validation.plausible){alert('Die Buchung kann nicht gespeichert werden. Kommen und Gehen müssen sich abwechseln; jede dokumentierte Uhrzeit muss mindestens fünf Minuten nach der vorherigen liegen.');return}
d.entries=entries;d.edited=true;d.modifiedAt=new Date().toISOString();if(!commitUxDay(uiState.singleEntryDate,d))return;closeModal('entryModal');refreshAllDerivedViews();showToast(`${type==='in'?'Kommen':'Gehen'} gespeichert. Tagessaldo und Zeitkonto wurden aktualisiert.`);
}
function restoreDeletedEntry(date,index,entry){
const d=clone(dayObject(date,true)),entries=clone(d.entries||[]);entries.splice(Math.min(index,entries.length),0,clone(entry));const validation=validateEntries(entries);
if(!validation.plausible){alert('Die Buchung konnte nicht wiederhergestellt werden, weil sich der Tag inzwischen geändert hat.');return}
d.entries=entries;d.edited=true;d.modifiedAt=new Date().toISOString();state.days[date]=d;touchDay(date);refreshAllDerivedViews();showToast(`${entry.type==='in'?'Kommen':'Gehen'} ${entry.logged||entry.actual} wiederhergestellt.`);
}
function openFullDayFromSingleEntry(){const k=uiState.singleEntryDate;if(k)runAfterDirtyCheck('entryModal',()=>openFullDayForDate(k))}
function openCommentEditor(date){
const source=dayObject(date).note||'';uiState.commentEditorContext={date};if($('quickAddModal').classList.contains('open'))closeModal('quickAddModal');$('commentModalTitle').textContent='Kommentar bearbeiten';$('commentContext').textContent=`Kommentar für ${formatContextDate(date)}`;$('commentText').value=source;openModal('commentModal');setTimeout(()=>$('commentText').focus(),80)
}
function cancelCommentEditor(){uiState.commentEditorContext=null;closeModal('commentModal')}
function applyCommentEditor(){
const context=uiState.commentEditorContext;if(!context)return;const note=$('commentText').value.trim();
const existing=dayObject(context.date),before=String(existing.note||'');if(before===note){uiState.commentEditorContext=null;closeModal('commentModal');return}
const d=clone(dayObject(context.date,true));d.note=note;d.edited=true;d.modifiedAt=new Date().toISOString();d.archived=Number(context.date.slice(0,4))<new Date().getFullYear();state.days[context.date]=d;touchDay(context.date);uiState.commentEditorContext=null;closeModal('commentModal');refreshAllDerivedViews();showToast(note?'Kommentar gespeichert':'Kommentar entfernt')
}

function validateDayEditorEntries(entries,date){
const errors=entries.map(()=>[]);entries.forEach((entry,i)=>{const expected=i%2===0?'in':'out';if(entry.type!==expected)errors[i].push(`Hier wird ${expected==='in'?'Kommen':'Gehen'} erwartet.`);if(!entry.actual||!isClock(entry.actual))errors[i].push('Tatsächliche Uhrzeit fehlt oder ist ungültig.');if(!entry.logged||!isClock(entry.logged))errors[i].push('Dokumentierte Uhrzeit fehlt oder ist ungültig.')});
const actual=normalizedEntryTimeline(entries,'actual'),logged=normalizedEntryTimeline(entries,'logged');if(entries.length&&!actual){const i=Math.max(1,entries.findIndex((_,idx)=>idx>0&&minutes(entries[idx].actual)-minutes(entries[idx-1].actual)<0&&minutes(entries[idx-1].actual)-minutes(entries[idx].actual)<360));errors[Math.min(errors.length-1,Math.max(0,i))].push('Die tatsächlichen Uhrzeiten überschneiden sich oder liegen in unzulässiger Reihenfolge.')}if(entries.length&&!logged){const i=Math.max(1,entries.findIndex((_,idx)=>idx>0&&minutes(entries[idx].logged)-minutes(entries[idx-1].logged)<5&&minutes(entries[idx-1].logged)-minutes(entries[idx].logged)<360));errors[Math.min(errors.length-1,Math.max(0,i))].push('Die dokumentierten Uhrzeiten benötigen mindestens fünf Minuten Abstand und eine eindeutige Reihenfolge.')}
if(date===todayKey()&&actual){const now=minutes(hm());actual.forEach((value,i)=>{if(value>now)errors[i].push('Zukünftige Arbeitszeitbuchungen sind nicht zulässig.')})}
if(actual&&actual.length>1&&actual.at(-1)-actual[0]>1440||logged&&logged.length>1&&logged.at(-1)-logged[0]>1440)errors.at(-1)?.push('Die Buchungsfolge umfasst mehr als 24 Stunden. Bitte auf mehrere Kalendertage aufteilen.');
const central=validateEntries(entries);if(entries.length&&!central.plausible&&!errors.some(list=>list.length))errors[0].push('Die Buchungsfolge ist nicht plausibel.');return{valid:errors.every(list=>!list.length),errors}
}

function topOpenModal(){return[...document.querySelectorAll('.modal.open')].at(-1)||null}
function modalFocusable(modal){return[...modal.querySelectorAll('button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[href],[tabindex]:not([tabindex="-1"])')].filter(el=>!el.hidden&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden')}
function trapModalFocus(event){if(event.key!=='Tab')return;const modal=topOpenModal();if(!modal)return;const items=modalFocusable(modal);if(!items.length){event.preventDefault();modal.focus();return}const first=items[0],last=items.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}else if(!modal.contains(document.activeElement)){event.preventDefault();first.focus()}}
function renderReports(){
const t=todayKey(),bal=balanceThrough(t);$('reportBalance').textContent=formatDuration(bal);$('reportBalance').className=bal<0?'red':'green';$('reportDay').max=t;$('reportDay').value=t;$('reportMonth').max=t.slice(0,7);$('reportMonth').value=t.slice(0,7);
const years=[];for(let y=new Date().getFullYear();y>=earliestYear();y--)years.push(`<option value="${y}">${y}</option>`);const oldYear=$('chartYear').value;$('reportYear').innerHTML=years.join('');$('chartYear').innerHTML=years.join('');$('chartYear').value=years.some(o=>o.includes(`value="${oldYear}"`))?oldYear:String(new Date().getFullYear());renderOvertimeChart();renderVacationOverview();renderBackupReminder();
}
function setChartMode(mode){uiState.chartMode='history';uiState.chartSelection=null;try{sessionStorage.setItem('arbeitszeit-chart-mode',mode)}catch(_e){}renderOvertimeChart()}
function chartSelect(kind,key){uiState.chartSelection={kind,key};renderOvertimeChart()}
function chartHistoryItems(){
const first=earliestYear(),now=new Date(),items=[];
for(let y=first;y<=now.getFullYear();y++)for(let m=0;m<12;m++){
if(y===now.getFullYear()&&m>now.getMonth())break;
const key=`${y}-${pad(m+1)}`,summary=monthResult(y,m),available=summary.days.length>0;
if(available)items.push({key,label:key,name:new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(new Date(y,m,1)),value:summary.closingBalance,summary,available:true});
}
if(!items.length){const key=todayKey().slice(0,7),summary=monthResult(Number(key.slice(0,4)),Number(key.slice(5,7))-1);items.push({key,label:key,name:key,value:balanceThrough(todayKey()),summary,available:true})}
const current=balanceThrough(todayKey()),last=items.at(-1);if(last)last.value=current;
return items;
}
function renderHistoryChart(host,detail,items){
 const w=360,h=235,left=43,right=349,top=18,bottom=207,plotW=right-left;
 const scale=chartScale89(items.map(i=>i.value)),grid=chartGrid89(scale,left,right,top,bottom),y=grid.y,zero=y(0);
 const x=i=>items.length===1?(left+right)/2:left+plotW*i/(items.length-1);
 const points=items.map((it,i)=>x(i).toFixed(2)+','+y(it.value).toFixed(2)).join(' ');
 const picked=items.find(i=>i.key===uiState.chartSelection?.key)||items.at(-1);
 const groups=[];items.forEach((it,i)=>{const year=it.key.slice(0,4);if(groups.at(-1)?.year===year)groups.at(-1).last=i;else groups.push({year,first:i,last:i})});
 let prevX=-Infinity;const labels=groups.map(g=>{const xx=Math.min(right-10,Math.max(left+10,(x(g.first)+x(g.last))/2));if(xx-prevX<32)return '';prevX=xx;return '<text class="chart-x89" x="'+xx+'" y="226" text-anchor="middle">'+g.year+'</text>'}).join('');
 const area=items.length>1?'<polygon class="history-area" points="'+x(0)+','+zero+' '+points+' '+x(items.length-1)+','+zero+'"/>':'';
 let svg='<svg viewBox="0 0 '+w+' '+h+'" role="group" aria-label="Kumulierter Zeitkontostand in Stunden">'+grid.svg+area+'<polyline class="history-line" points="'+points+'"/>'+labels;
 items.forEach((it,i)=>{const xx=x(i),selected=it.key===picked.key,half=plotW/Math.max(1,items.length-1)/2;
  svg+='<g class="history-point '+(selected?'selected':'')+'" data-chart-key="'+it.key+'" tabindex="0" role="button" aria-pressed="'+selected+'" aria-label="'+esc(it.name+' '+formatDuration(it.value)+' h')+'"><rect class="chart-hit" x="'+Math.max(left,xx-half)+'" y="'+top+'" width="'+(Math.min(right,xx+half)-Math.max(left,xx-half))+'" height="'+(bottom-top)+'"/><circle cx="'+xx+'" cy="'+y(it.value)+'" r="'+(selected?4:1.6)+'"/></g>';
 });
 host.innerHTML=svg+'</svg>';
 host.querySelectorAll('[data-chart-key]').forEach(el=>{const act=()=>chartSelect('history',el.dataset.chartKey);el.addEventListener('click',act);el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();act();host.querySelector('[data-chart-key="'+el.dataset.chartKey+'"]')?.focus()}})});
 uiState.chartSelection={kind:'history',key:picked.key};
 detail.innerHTML='<div><span>'+esc(picked.name)+'</span><strong class="'+(picked.value<0?'red':'green')+'">'+formatDuration(picked.value)+' h</strong></div>';
}
function renderOvertimeChart(){
 const host=$('overtimeChart'),detail=$('chartDetail');if(!host||!detail)return;
 uiState.chartMode='history';
 const items=chartHistoryItems();
 $('chartSubtitle').textContent='Kumulierter Zeitkontostand (h)';
 $('chartHistoryRange').textContent='Zeitraum '+items[0].key.slice(0,4)+'–'+items.at(-1).key.slice(0,4);
 renderHistoryChart(host,detail,items);
}
function refreshAllDerivedViews(){
renderToday();
if($('times').classList.contains('active')){renderReports();renderTimes()}
if($('reports').classList.contains('active'))renderVacationOverview();
if($('settings').classList.contains('active'))renderSettings();renderBackupReminder();
}
function formatContextDate(k){return formatDate(k,{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'})}

function openAbsenceTypePicker(date=uiState.quickContextDate){
uiState.quickContextDate=date;closeModal('quickAddModal');$('absenceTypeQuickTitle').textContent='Abwesenheit eintragen';$('absenceTypeContext').textContent=`Bezugsdatum: ${formatContextDate(date)}`;openModal('absenceTypeModal')
}
function openQuickAbsence(code,date=uiState.quickContextDate){
uiState.quickContextDate=date;uiState.quickAbsenceCode=code;closeModal('absenceTypeModal');$('quickAbsenceTitle').textContent=`${absenceLabel(code)} eintragen`;$('quickAbsenceTypeLabel').textContent=absenceLabel(code);$('quickAbsenceFrom').value=date;$('quickAbsenceTo').value=date;$('quickAbsenceExtent').value='full';$('quickAbsenceNote').value='';updateQuickAbsenceConflict();openModal('quickAbsenceModal')
}
function quickAbsencePlan(){
const from=$('quickAbsenceFrom').value,to=$('quickAbsenceTo').value,extent=$('quickAbsenceExtent').value;if(!from||!to||from>to)return{error:'Das Von-Datum darf nicht nach dem Bis-Datum liegen.'};
if(extent==='half'&&from!==to)return{error:'Ein halber Tag ist nur bei einem einzelnen Datum möglich.'};
const range=dateRange(from,to),workdays=range.filter(isAbsenceWorkday),conflicts=workdays.filter(k=>absenceConflict(k,null));return{from,to,extent,range,workdays,conflicts};
}
function quickAbsenceConflictText(){
const plan=quickAbsencePlan();if(plan.error)return plan.error;if(!plan.workdays.length)return'Im ausgewählten Zeitraum liegt kein regulärer Soll-Arbeitstag.';if(plan.conflicts.length)return`An ${plan.conflicts.length} Tag(en) bestehen bereits Buchungen oder Abwesenheiten. Diese werden nicht überschrieben.`;return'';
}
function updateQuickAbsenceConflict(){
const plan=quickAbsencePlan(),box=$('quickAbsenceConflict'),preview=$('quickAbsencePreview');if(plan.error){preview.innerHTML=`<b>Eingaben prüfen</b>${esc(plan.error)}`;}else{const skipped=plan.range.length-plan.workdays.length;preview.innerHTML=`<b>${esc(absenceLabel(uiState.quickAbsenceCode))} · ${plan.extent==='half'?'Halber Tag':'Ganzer Tag'}</b><div class="summary-line"><span>Berücksichtigte Arbeitstage</span><strong>${plan.workdays.length}</strong></div>${skipped?`<div class="summary-line"><span>Ausgelassene Wochenend-/Feiertage</span><strong>${skipped}</strong></div>`:''}`;}
const text=quickAbsenceConflictText();box.hidden=!text;box.textContent=text;$('saveQuickAbsence').disabled=!!text;
}
function saveQuickAbsence(){
const plan=quickAbsencePlan(),conflict=quickAbsenceConflictText();if(conflict){alert(conflict);return}const note=$('quickAbsenceNote').value.trim(),nowIso=new Date().toISOString(),label=absenceLabel(uiState.quickAbsenceCode),groupId=newAbsenceGroupId();
plan.workdays.forEach(k=>{const d=clone(dayObject(k,true));d.absence=label;d.absenceCode=uiState.quickAbsenceCode;d.absenceDuration=plan.extent;delete d.absenceMinutes;d.absenceNote=note;d.absenceGroupId=groupId;d.absenceCreatedAt=nowIso;d.absenceUpdatedAt=nowIso;d.edited=true;d.modifiedAt=nowIso;d.archived=Number(k.slice(0,4))<new Date().getFullYear();state.days[k]=d});
state.settings.lastActivityAt=nowIso;saveState();closeModal('quickAbsenceModal');refreshAllDerivedViews();showToast(`${label} für ${plan.workdays.length} Arbeitstag(e) gespeichert.`)
}

function workdayIssueSignature(k,d,kind,status){return JSON.stringify({date:k,kind,status,entries:(d.entries||[]).map(e=>({type:e.type,actual:e.actual||'',logged:e.logged||''})),pauseMinutes:Number(d.pauseMinutes)||0,absence:d.absence||null,absenceCode:dayAbsenceCode(d),absenceDuration:absenceDuration(d),targetMinutes:targetMinutesForDate(k,d)})}
function workdayReviewMatches(review,signature){
 if(!review?.signature)return false;if(review.signature===signature)return true;
 try{const before=JSON.parse(review.signature),after=JSON.parse(signature);
 if(!([480,240].includes(before.targetMinutes)&&after.targetMinutes===before.targetMinutes*39/40))return false;
 before.targetMinutes=after.targetMinutes;return JSON.stringify(before)===signature;}catch(_e){return false}
}
function workdayIssueForDate(k,{includeReviewed=false}={}){const d=dayObject(k);if(k>=todayKey()||k<TRACKING_START_DATE)return null;const entries=d.entries||[];if(scheduledTargetMinutes(k)<=0&&!entries.length)return null;const halfAbsence=!!d.absence&&absenceDuration(d)==='half';if(d.absence&&!halfAbsence)return null;let kind=null,status='';if(!entries.length){kind='missing';status=halfAbsence?'Arbeitszeit zum halben Abwesenheitstag fehlt':'Ohne Buchung'}else{status=dayStatus(d);if(status==='Vollständig'||(status==='Halbe Abwesenheit + Arbeitszeit'&&!calculateDay(d).incomplete))return null;if(halfAbsence&&calculateDay(d).incomplete)status='Unvollständige Buchung am halben Abwesenheitstag';kind='incomplete'}const signature=workdayIssueSignature(k,d,kind,status),review=d.workdayIssueReview;const reviewed=workdayReviewMatches(review,signature);if(!includeReviewed&&reviewed)return null;return{date:k,kind,status,signature,reviewed}}
function workdayIssues(){const result=[],end=parseDateKey(todayKey());end.setDate(end.getDate()-1);let current=parseDateKey(TRACKING_START_DATE);for(;current<=end;current.setDate(current.getDate()+1)){const issue=workdayIssueForDate(dateKey(current));if(issue)result.push(issue)}return result}
function confirmWorkdayIssue(date){const issue=workdayIssueForDate(date,{includeReviewed:true});if(!issue){showToast('Für diesen Tag besteht kein offener Prüfhinweis mehr.');refreshAllDerivedViews();return}if(!confirm('Der Tag wurde geprüft. Die angezeigten Minusstunden sind korrekt und es sind keine weiteren Eingaben erforderlich?'))return;const d=dayObject(date,true);d.workdayIssueReview={signature:issue.signature,reviewedAt:new Date().toISOString(),label:'Geprüft – Minusstunden sind korrekt'};state.days[date]=d;touchDay(date);closeModal('workdayIssuesModal');refreshAllDerivedViews();showToast('Arbeitstag als geprüft bestätigt. Der Zähler unter „Zeiten“ wurde aktualisiert.')}
let lastIssueIndicatorDate='';
function renderWorkdayIssueIndicators(){
 lastIssueIndicatorDate=todayKey();
const issues=workdayIssues(),count=issues.length,badge=$('timesOpenBadge'),row=$('timesOpenWorkdays');
if(badge){badge.hidden=!count;badge.textContent=count>99?'99+':String(count);badge.setAttribute('aria-label',`${count} ${count===1?'offener Arbeitstag':'offene Arbeitstage'}`);badge.closest('button')?.setAttribute('aria-label',count?`Zeiten, ${count} ${count===1?'offener Arbeitstag':'offene Arbeitstage'}`:'Zeiten')}
if(row){row.hidden=!count;if(count)$('timesOpenWorkdaysTitle').textContent=`${count} ${count===1?'offener Arbeitstag':'offene Arbeitstage'}`}
}
function openWorkdayIssues(){
const issues=workdayIssues(),missing=issues.filter(issue=>issue.kind==='missing').length,incomplete=issues.length-missing;$('workdayIssuesSummary').textContent=issues.length?`${issues.length} ${issues.length===1?'offener Arbeitstag':'offene Arbeitstage'} · ${missing} ohne Buchung · ${incomplete} unvollständig`:'Keine offenen Arbeitstage';$('workdayIssuesList').innerHTML=issues.map(issue=>`<article><div><b>${formatContextDate(issue.date)}</b><span>${esc(issue.status)}</span></div><div><button type="button" class="issue-primary-button" onclick="openIssueDay('${issue.date}')">Buchung ergänzen</button><button type="button" onclick="openIssueAbsence('${issue.date}')">Abwesenheit</button><button type="button" class="issue-reviewed-button" onclick="confirmWorkdayIssue('${issue.date}')">Als geprüft bestätigen</button></div></article>`).join('')||'<div class="empty">Keine offenen Arbeitstage.</div>';openModal('workdayIssuesModal')
}
function openIssueDay(date){closeModal('workdayIssuesModal');openMissingBooking(date)}
function openIssueAbsence(date){closeModal('workdayIssuesModal');openAbsenceTypePicker(date)}
function setAbsenceType(code){$('absenceType').value=code||'vacation'}
function prepareAbsenceEndDate({force=false}={}){
  const from=$('absenceFrom'),to=$('absenceTo');if(!from||!to)return;
  const start=from.value;to.min=start||TRACKING_START_DATE;
  if(start&&(force||!uiState.absenceToUserAdjusted||!to.value||to.value<start))to.value=start;
}
function onAbsenceFromChanged(){prepareAbsenceEndDate();updateAbsenceSummary()}
function onAbsenceToChanged(){const from=$('absenceFrom').value,to=$('absenceTo');uiState.absenceToUserAdjusted=true;to.min=from||TRACKING_START_DATE;if(from&&(!to.value||to.value<from))to.value=from;updateAbsenceSummary()}
function prepareAbsenceToPicker(){const from=$('absenceFrom').value,to=$('absenceTo');if(!to)return;to.min=from||TRACKING_START_DATE;if(from&&(!to.value||to.value<from))to.value=from}
function openNewAbsence(code='vacation',date=todayKey()){
['quickAddModal','absenceTypeModal','quickAbsenceModal','vacationManagerModal'].forEach(id=>{if($(id)?.classList.contains('open'))closeModal(id)});uiState.absenceEditorContext={mode:'new',scope:'range',originalGroupId:null,sourceDate:date,originalDates:[]};
$('absenceModalTitle').textContent='Abwesenheit eintragen oder bearbeiten';setAbsenceType(code);uiState.absenceToUserAdjusted=false;$('absenceFrom').value=date;$('absenceTo').value=date;prepareAbsenceEndDate({force:true});$('absenceExtent').value='full';$('absenceNote').value='';$('absenceConflictPolicy').value='abort';$('absenceDeleteActions').hidden=true;updateAbsenceSummary();openModal('absenceModal');
}
function openAbsenceEditorForDay(k,scope='day'){
const d=dayObject(k);if(!d.absence){openNewAbsence('vacation',k);return}
const group=scope==='group'&&d.absenceGroupId?absenceGroupDays(d.absenceGroupId):[d],from=group[0]?.date||k,to=group.at(-1)?.date||k;
uiState.absenceEditorContext={mode:'edit',scope,originalGroupId:d.absenceGroupId||null,sourceDate:k,originalDates:group.map(x=>x.date)};
$('absenceModalTitle').textContent='Abwesenheit eintragen oder bearbeiten';setAbsenceType(d.absenceCode||absenceCodeFromLabel(d.absence));uiState.absenceToUserAdjusted=from!==to;$('absenceFrom').value=from;$('absenceTo').value=to;prepareAbsenceEndDate();$('absenceExtent').value=absenceDuration(d);$('absenceNote').value=d.absenceNote||'';$('absenceConflictPolicy').value='abort';$('absenceDeleteActions').hidden=false;$('deleteAbsenceGroupBtn').hidden=!(d.absenceGroupId&&absenceGroupDays(d.absenceGroupId).length>1);updateAbsenceSummary();openModal('absenceModal');
}
function absenceConflict(k,excludeGroupId){
const d=state.days[k];if(!d)return false;
const otherAbsence=d.absence&&(!excludeGroupId||d.absenceGroupId!==excludeGroupId);
return !!((d.entries||[]).length||Number(d.pauseMinutes)||otherAbsence);
}
function absencePlan(){
const from=$('absenceFrom').value,to=$('absenceTo').value,extent=$('absenceExtent').value,code=$('absenceType').value;if(!from||!to||from>to)return{error:'Das Von-Datum darf nicht nach dem Bis-Datum liegen.'};
if(extent==='half'&&from!==to)return{error:'Ein halber Tag ist nur bei einem einzelnen Datum möglich.'};
const range=dateRange(from,to),workdays=range.filter(isAbsenceWorkday),originalDates=new Set(uiState.absenceEditorContext?.originalDates||[]),conflicts=workdays.filter(k=>!originalDates.has(k)&&absenceConflict(k,null)),total=workdays.reduce((n,k)=>{const base=scheduledTargetMinutes(k);return n+(code==='timeOff'?base:(extent==='half'?Math.round(base/2):0))},0);
return{from,to,range,workdays,conflicts,total,code,extent};
}

function deleteAbsenceFromModal(scope){const k=uiState.absenceEditorContext?.sourceDate||$('absenceFrom').value;deleteAbsenceForDay(k,scope)}

function downloadBlob(name,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2500)}
function backupTimestamp(date=new Date()){return `${dateKey(date)}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`}
function createBackupPayload(exportedAt=new Date()){return{format:BACKUP_FORMAT,version:2,appVersion:APP_VERSION,exportedAt:exportedAt.toISOString(),schemaVersion:CURRENT_SCHEMA,recordCount:Object.values(state.days||{}).reduce((n,d)=>n+(d.entries?.length||0),0),dayCount:Object.keys(state.days||{}).length,state:clone(state)}}
function createBackupFile(stamp=backupTimestamp(),exportedAt=new Date()){const payload=createBackupPayload(exportedAt);return new File([JSON.stringify(payload)],`Arbeitszeit_Backup_${stamp}.json`,{type:'application/json',lastModified:exportedAt.getTime()})}
function validateBackupEnvelope(raw){if(!raw||typeof raw!=='object'||raw.format!==BACKUP_FORMAT)throw new Error('Die Datei gehört nicht zu dieser Arbeitszeit-App.');if(!raw.state||typeof raw.state!=='object')throw new Error('Die Sicherung enthält keinen vollständigen App-Zustand.');const suppliedSchema=Math.max(Number(raw.schemaVersion)||0,Number(raw.state?.schemaVersion)||0,Number(raw.state?.settings?.schemaVersion)||0);if(suppliedSchema>CURRENT_SCHEMA)throw new Error(`Diese Sicherung verwendet Datenschema ${suppliedSchema}. Die installierte App unterstützt höchstens Schema ${CURRENT_SCHEMA}. Bitte zuerst die App aktualisieren.`);const checked=validateStateShape(raw.state),expanded=checked.compact===true?expandCompact(checked):checked;const days=Object.values(expanded.days||{}),entries=days.reduce((n,d)=>n+(d.entries?.length||0),0);if(raw.dayCount!=null&&Number(raw.dayCount)!==days.length)throw new Error('Anzahl der Tagesdatensätze stimmt nicht überein.');if(raw.recordCount!=null&&Number(raw.recordCount)!==entries)throw new Error('Anzahl der Buchungen stimmt nicht überein.');return{state:expanded,meta:{exportedAt:raw.exportedAt||raw.savedAt||null,appVersion:raw.appVersion||'unbekannt',days:days.length,entries}}}
const CRC_TABLE=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(data){let c=0xffffffff;for(const b of data)c=CRC_TABLE[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0}
function u16(n){return new Uint8Array([n&255,(n>>>8)&255])}function u32(n){return new Uint8Array([n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255])}
function concatBytes(parts){const len=parts.reduce((n,p)=>n+p.length,0),out=new Uint8Array(len);let o=0;for(const p of parts){out.set(p,o);o+=p.length}return out}
function zipStore(files){const enc=new TextEncoder(),locals=[],centrals=[];let offset=0;for(const f of files){const name=enc.encode(f.name),data=f.data instanceof Uint8Array?f.data:enc.encode(String(f.data)),crc=crc32(data);const local=concatBytes([u32(0x04034b50),u16(20),u16(0x0800),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),name,data]);locals.push(local);const central=concatBytes([u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(0),u16(0),u16(0),u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(offset),name]);centrals.push(central);offset+=local.length}const cd=concatBytes(centrals),body=concatBytes(locals);return concatBytes([body,cd,u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),u32(cd.length),u32(body.length),u16(0)])}
function xml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]))}
function excelSerial(k){return(Date.UTC(...k.split('-').map((v,i)=>Number(v)-(i===1?1:0)))-Date.UTC(1899,11,30))/86400000}
function colName(n){let s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)}return s}
function cellXml(v,r,c,style=0,type=null){const ref=`${colName(c)}${r}`;if(v==null||v==='')return`<c r="${ref}" s="${style}"/>`;if(type==='n'||typeof v==='number')return`<c r="${ref}" s="${style}"><v>${Number(v)}</v></c>`;return`<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`}
function sheetXml(rows,widths,{filter=true,freeze=true}={}){const maxCols=Math.max(1,...rows.map(r=>r.length)),data=rows.map((row,ri)=>`<row r="${ri+1}">${row.map((x,ci)=>cellXml(x.v,ri+1,ci+1,x.s||0,x.t)).join('')}</row>`).join('');const cols=widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('');const pane=freeze?'<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>':'<sheetViews><sheetView workbookViewId="0"/></sheetViews>';const af=filter&&rows.length?`<autoFilter ref="A1:${colName(maxCols)}${rows.length}"/>`:'';return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${pane}<cols>${cols}</cols><sheetData>${data}</sheetData>${af}</worksheet>`}
function H(v){return{v,s:1}}function T(v){return{v,s:0}}function D(k){return{v:excelSerial(k),s:2,t:'n'}}function TM(v){return v?{v:minutes(v)/1440,s:3,t:'n'}:T('')}function DUR(v,diff=false){if(diff)return{v:formatDuration(v),s:0};return{v:Number(v||0)/1440,s:4,t:'n'}}
function exportDays(){return calendarRecords(TRACKING_START_DATE,todayKey())}
function allTimeResult(){
 const l=ledger(),totals=emptyMetric();for(const m of Object.values(l.metrics))addMetric(totals,m);
 const days=calendarRecords(TRACKING_START_DATE,l.cutoff),countable=days.filter(d=>isCountable(d,l.cutoff));
 return {totals:{...totals,entries:days.reduce((n,d)=>n+(d.entries||[]).length,0)},days,countable,first:countable[0]?.date||days[0]?.date||'',last:countable.at(-1)?.date||days.at(-1)?.date||'',closing:l.closing};
}

function reportHistoryComparison(d,dr){
 const c=dr.calc,legacyNet=Number(d.excelNetMinutes)||0,legacyTarget=Number(d.excelTargetMinutes)||0,legacyDiff=Number(d.excelDiffMinutes)||0,legacyBalance=Number(d.excelBalanceMinutes)||0;
 return{legacyNet,legacyTarget,legacyDiff,legacyBalance,currentBalance:dr.balance,netDelta:c.net-legacyNet,targetDelta:c.target-legacyTarget,diffDelta:c.diff-legacyDiff,balanceDelta:dr.balance-legacyBalance};
}

function makeWorkbook(){
const {days,countable,first,last,totals,closing}=allTimeResult();
const overview=[[H('Kennzahl'),H('Wert')],[T('Sicherungsdatum'),T(new Date().toLocaleString('de-DE'))],[T('Datenzeitraum'),T(first&&last?`${first} bis ${last}`:'Keine Daten')],[T('App-Version'),T(APP_VERSION)],[T('Aktueller Zeitkontostand'),DUR(closing,true)],[T('Gesamte Nettoarbeitszeit'),DUR(totals.net)],[T('Gesamte Sollzeit'),DUR(totals.target)],[T('Angerechnete manuelle Pausen'),DUR(totals.pause)],[T('Gesamte Differenz'),DUR(totals.diff,true)],[T('Berücksichtigte Kalendertage'),{v:countable.length,t:'n'}],[T('Anzahl einzelner Buchungen'),{v:totals.entries,t:'n'}]];
const daily=[[H('Datum'),H('Wochentag'),H('Erster Arbeitsbeginn'),H('Letztes Arbeitsende'),H('Bruttozeit'),H('Gebuchte Unterbrechung'),H('Erfasste manuelle Pause'),H('Angerechnete manuelle Pause'),H('Nettozeit'),H('Sollzeit'),H('Tagesdifferenz'),H('Zeitkontostand nach diesem Tag'),H('Status'),H('Kommentar'),H('Plan-Sollzeit'),H('Netto vorläufig'),H('Prüfhinweise')]];
for(const d of days){const dr=dayResult(d.date),c=dr.calc,ins=(d.entries||[]).filter(e=>e.type==='in'),outs=(d.entries||[]).filter(e=>e.type==='out');daily.push([D(d.date),T(formatDate(d.date,{weekday:'long'})),TM(ins[0]?.logged||ins[0]?.actual),TM(outs.at(-1)?.logged||outs.at(-1)?.actual),DUR(c.gross),DUR(dr.bookedPause),DUR(c.enteredPause),DUR(dr.metric.pause),DUR(dr.metric.net),DUR(dr.metric.target),DUR(dr.metric.diff,true),DUR(dr.balance,true),T(dr.status),T([dr.note,dr.absenceNote&&dr.absenceNote!==dr.note?dr.absenceNote:'',dr.reviewLabel].filter(Boolean).join('\n')),DUR(c.target),dr.provisionalNet===null?T(''):DUR(dr.provisionalNet),T(dr.issues.map(i=>i.label).join('\n'))])}
const bookings=[[H('Datum'),H('Typ'),H('Tatsächliche Uhrzeit'),H('Dokumentierte Uhrzeit'),H('Herkunft'),H('Manuell geändert'),H('Änderungszeitpunkt')]];
for(const d of days)for(const e of d.entries||[])bookings.push([D(d.date),T(e.type==='in'?'Kommen':'Gehen'),TM(e.actual),TM(e.logged),T(entrySource(d,e)),T(e.edited||d.edited?'Ja':'Nein'),T((e.editedAt||d.modifiedAt||'').replace('T',' ').slice(0,19))]);
const months=[[H('Monat'),H('Nettozeit'),H('Sollzeit'),H('Pausenzeit'),H('Monatsdifferenz'),H('Zeitkontostand am Monatsende'),H('Berücksichtigte Tage')]],years=[[H('Jahr'),H('Nettozeit'),H('Sollzeit'),H('Pausenzeit'),H('Jahresdifferenz'),H('Zeitkontostand am Jahresende'),H('Berücksichtigte Tage')]];
const monthKeys=[...new Set(dateRange(TRACKING_START_DATE,todayKey()).map(k=>k.slice(0,7)))].sort();for(const mk of monthKeys){const [y,m]=mk.split('-').map(Number),ss=monthResult(y,m-1);months.push([T(new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(new Date(y,m-1,1))),DUR(ss.net),DUR(ss.target),DUR(ss.pause),DUR(ss.diff,true),DUR(ss.closing,true),{v:ss.days.filter(dr=>dr.calc.counted).length,t:'n'}])}
const yearKeys=[...new Set(monthKeys.map(k=>Number(k.slice(0,4))))].sort();for(const y of yearKeys){const ss=yearResult(y);years.push([{v:y,t:'n'},DUR(ss.net),DUR(ss.target),DUR(ss.pause),DUR(ss.diff,true),DUR(ss.closing,true),{v:ss.months.reduce((n,m)=>n+m.days.filter(dr=>dr.calc.counted).length,0),t:'n'}])}
const history=[[H('Datum'),H('Import Netto'),H('Neu Netto'),H('Delta Netto'),H('Import Soll'),H('Neu Soll'),H('Delta Soll'),H('Import Saldo'),H('Neu Saldo'),H('Delta Saldo'),H('Import Tagesstand'),H('Neu Tagesstand'),H('Delta Tagesstand'),H('Historisch einbezogen'),H('Bereinigung / Hinweis')]];
for(const d of days.filter(x=>x.sourceYear||Number.isFinite(Number(x.excelDiffMinutes)))){const dr=dayResult(d.date),c=dr.calc,{legacyNet,legacyTarget,legacyDiff,legacyBalance,currentBalance,netDelta,targetDelta,diffDelta,balanceDelta}=reportHistoryComparison(d,dr);history.push([D(d.date),DUR(legacyNet),DUR(c.net),DUR(netDelta,true),DUR(legacyTarget),DUR(c.target),DUR(targetDelta,true),DUR(legacyDiff,true),DUR(c.diff,true),DUR(diffDelta,true),DUR(legacyBalance,true),DUR(currentBalance,true),DUR(balanceDelta,true),T(d.excelIncludedInSummary===false?'Nein':'Ja'),T(d.dataCorrection||'')])}
const settings=[[H('Einstellung'),H('Wert')],[T('Name im Bericht'),T(state.settings.employeeName||'')],[T('Tägliche Sollzeit heute'),DUR(targetMinutesFromSettings(todayKey(),state.settings))],[T('Sollzeitregeln'),T(normalizeTargetRules(state.settings.targetRules).map(r=>`${r.from}: ${formatDuration(r.minutes,{signed:false})}`).join(' | '))],[T(`Startwert Zeitkonto am ${TRACKING_START_DATE}`),DUR(state.settings.startBalanceMinutes||0,true)],[T('Feiertagsregion heute'),T(HOLIDAY_REGIONS[holidayRegionFromSettings(todayKey(),state.settings)])],[T('Bundeslandregeln'),T(normalizeHolidayRegionRules(state.settings.holidayRegionRules).map(r=>`${r.from}: ${HOLIDAY_REGIONS[r.region]}`).join(' | '))],[T('Heiligabend frei'),T(state.settings.freeChristmasEve!==false?'Ja':'Nein')],[T('Silvester frei'),T(state.settings.freeNewYearsEve!==false?'Ja':'Nein')],[T('Heute-Widget aktiviert'),T(state.settings.todayWidgetEnabled!==false?'Ja':'Nein')],[T('Buchungsquittierton'),T(state.settings.bookingSoundEnabled===true?'Ja':'Nein')],[T('Unterschriftsbereich'),T(state.settings.reportSignature!==false?'Ja':'Nein')],...[...Object.entries(vacationEntitlements()).sort(([a],[b])=>a.localeCompare(b)).flatMap(([year,value])=>[[T(`Urlaubsanspruch ${year}`),{v:Math.max(0,Number(value.days)||0),t:'n'}],[T(`Urlaubsübertrag ${year}`),{v:Math.max(0,Number(value.carryover)||0),t:'n'}]])],[T('Datenschema'),{v:CURRENT_SCHEMA,t:'n'}],[T('App-Version'),T(APP_VERSION)]];
const minutesRows=[[H('Datum'),H('Netto (Min.)'),H('Soll (Min.)'),H('Pause manuell (Min.)'),H('Saldo (Min.)'),H('Zeitkonto (Min.)')]];const N=v=>({v:Number(v),t:'n'});for(const d of days){const r=dayResult(d.date);minutesRows.push([D(d.date),N(r.metric.net),N(r.metric.target),N(r.metric.pause),N(r.metric.diff),N(r.balance)])}
const weeks=[[H('Kalenderwoche'),H('Von'),H('Bis / Stichtag'),H('Netto (Min.)'),H('Soll (Min.)'),H('Manuelle Pause (Min.)'),H('Saldo (Min.)'),H('Zeitkonto (Min.)')]];for(let k=dateKey(weekStart(TRACKING_START_DATE));k<=todayKey();k=addDays(parseDateKey(k),7)){const r=weekReportResult(k);weeks.push([T(isoWeekLabel(k)),D(r.start),D(r.cutoff),N(r.workedMinutes),N(r.targetMinutes),N(r.pauseMinutes),N(r.periodDelta),N(r.closingBalance)])}
const vacationAccounts=[[H('Jahr'),H('Jahresanspruch'),H('Übertrag'),H('Bestätigt am'),H('Übertragsfrist'),H('Übertrag genommen'),H('Übertrag geplant'),H('Übertrag verfügbar'),H('Nach Frist zur Prüfung'),H('Verfall bestätigt'),H('Jahresurlaub genommen'),H('Jahresurlaub geplant'),H('Jahresurlaub verbleibend'),H('Gesamt verfügbar'),H('Prüfhinweise')]];
for(const y of vacationYearOptions().slice().reverse()){const q=vacationResultForYear(y),review=carryReview91(y);vacationAccounts.push([N(y),N(q.ent.days),N(q.ent.carryover),T(review?.confirmedAt?new Date(review.confirmedAt).toLocaleString('de-DE'):'–'),q.deadline?D(q.deadline):T('–'),N(q.carryTaken),N(q.carryPlanned),N(q.carryRemaining),N(q.carryPending||0),N(q.carryForfeited||0),N(q.annualTaken),N(q.annualPlanned),N(q.annualRemaining),N(q.totalRemaining),T(q.guard.issues.join(' | '))])}
const sheets=[['Übersicht',overview,[32,28],false],['Tagesübersicht',daily,[12,14,18,18,14,24,24,26,14,14,16,24,26,34,16,18,42],true],['Buchungen',bookings,[12,12,18,20,24,18,24],true],['Monatsübersicht',months,[22,16,16,16,18,28,18],true],['Jahresübersicht',years,[12,16,16,16,18,28,18],true],['Historienvergleich',history,[12,16,16,16,16,16,16,16,16,16,20,20,20,20,54],true],['Einstellungen',settings,[34,28],false],['Minutenwerte',minutesRows,[13,18,18,24,18,21],true],['Wochenübersicht',weeks,[18,13,16,18,18,24,18,21],true],['Urlaubskonten',vacationAccounts,[12,18,14,24,16,20,20,20,22,18,22,22,22,18,58],true]];
const files=[];files.push({name:'[Content_Types].xml',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`});
files.push({name:'_rels/.rels',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`});
files.push({name:'xl/workbook.xml',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sh,i)=>`<sheet name="${xml(sh[0])}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`});
files.push({name:'xl/_rels/workbook.xml.rels',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`});
files.push({name:'xl/styles.xml',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="dd.mm.yyyy"/><numFmt numFmtId="165" formatCode="hh:mm"/><numFmt numFmtId="166" formatCode="[h]:mm;-[h]:mm"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font><font><color rgb="FF008000"/><sz val="11"/><name val="Calibri"/></font><font><color rgb="FFC00000"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF315B7D"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="2" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="166" fontId="3" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`});
sheets.forEach((sh,i)=>files.push({name:`xl/worksheets/sheet${i+1}.xml`,data:sheetXml(sh[1],sh[2],{filter:sh[3],freeze:true})}));return new Blob([zipStore(files)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
function createExcelFile(stamp=backupTimestamp(),exportedAt=new Date()){return new File([makeWorkbook()],`Arbeitszeit_Auswertung_${stamp}.xlsx`,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',lastModified:exportedAt.getTime()})}
function sharePackage(){
 const now=new Date(),stamp=backupTimestamp(now);
 uiState.pendingShareFiles=[createBackupFile(stamp,now),null];
 $('fallbackJsonName').textContent=uiState.pendingShareFiles[0].name;
 $('fallbackExcelName').textContent='Excel wird separat beim Export erstellt';
 openModal('shareFallbackModal');
}
async function downloadFallbackFile(kind,share=true){
 try{
 const isJson=kind==='json';
 const file=isJson?uiState.pendingShareFiles?.[0]:createExcelFile();
 if(!file)throw new Error('Bitte Sicherungsdialog erneut öffnen.');
 if(uiState.backupBusy)return;
 uiState.backupBusy=true;
 try{
  if(share&&navigator.share&&navigator.canShare?.({files:[file]})){
   try{await navigator.share({files:[file]});}catch(e){if(e?.name==='AbortError')return;downloadBlob(file.name,file)}
  }else downloadBlob(file.name,file);
  if(isJson){closeModal('shareFallbackModal');openBackupSuccessConfirm();}
  else showToast('Excel-Export gestartet. Zielordner bitte prüfen.');
 }finally{uiState.backupBusy=false}
 }catch(e){alert('Export fehlgeschlagen: '+(e.message||'Unbekannter Fehler'))}
}
function openBackupSuccessConfirm(){openModal('backupSuccessModal')}
function cancelBackupSuccess(){closeModal('backupSuccessModal');openModal('shareFallbackModal')}
function confirmBackupSuccess(){
 const previous=state.settings.lastExternalBackupAt,notice=storageNotice;
 state.settings.lastExternalBackupAt=new Date().toISOString();
 if(!saveState({force:true})){state.settings.lastExternalBackupAt=previous;storageNotice=notice||storageNotice;return}
 storageNotice='';renderSettings();renderBackupReminder();closeModal('backupSuccessModal');showToast('JSON-Sicherung bestätigt');
}
function formatExternalBackup(value){if(!value)return'Noch nicht bestätigt';const date=new Date(value);if(Number.isNaN(date.getTime()))return'Noch nicht bestätigt';return new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(date)}
function pdfWinAnsiByte(ch){
const code=ch.charCodeAt(0),map={0x20ac:128,0x201a:130,0x0192:131,0x201e:132,0x2026:133,0x2020:134,0x2021:135,0x02c6:136,0x2030:137,0x0160:138,0x2039:139,0x0152:140,0x017d:142,0x2018:145,0x2019:146,0x201c:147,0x201d:148,0x2022:149,0x2013:150,0x2014:151,0x02dc:152,0x2122:153,0x0161:154,0x203a:155,0x0153:156,0x017e:158,0x0178:159};
if(code<=255)return code;return map[code]||63
}
function pdfBytes(text){const out=new Uint8Array(String(text).length);for(let i=0;i<out.length;i++)out[i]=pdfWinAnsiByte(String(text)[i]);return out}
function pdfEscape(value){let out='';for(const ch of String(value??'').replace(/[\r\n\t]+/g,' ')){const b=pdfWinAnsiByte(ch);if(b===40||b===41||b===92)out+='\\'+String.fromCharCode(b);else if(b<32)out+=' ';else out+=String.fromCharCode(b)}return out}
// Standard PDF Helvetica / Helvetica-Bold WinAnsi glyph widths, 1/1000 em.
const PDF_WIDTH_REGULAR=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,350,556,350,222,556,333,1000,556,556,333,1000,667,333,1000,350,611,350,350,222,222,333,333,350,556,1000,333,1000,500,333,944,350,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500];
const PDF_WIDTH_BOLD=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,350,556,350,278,556,500,1000,556,556,333,1000,667,333,1000,350,611,350,350,278,278,500,500,350,556,1000,333,1000,556,333,944,350,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556];
function pdfTextWidth(text,size,bold=false){const widths=bold?PDF_WIDTH_BOLD:PDF_WIDTH_REGULAR;let units=0;for(const ch of String(text??''))units+=widths[pdfWinAnsiByte(ch)]||0;return units*size/1000;}
function pdfFitText(text,width,size){let value=String(text??'');if(pdfTextWidth(value,size)<=width)return value;while(value.length>1&&pdfTextWidth(value+'…',size)>width)value=value.slice(0,-1);return value+'…'}
function pdfText(cmd,text,x,y,size=9,bold=false,align='left',maxWidth=null){let value=String(text??'');if(maxWidth)value=pdfFitText(value,maxWidth,size);let tx=x;if(align==='right')tx=x-pdfTextWidth(value,size,bold);else if(align==='center')tx=x-pdfTextWidth(value,size,bold)/2;cmd.push(`BT /${bold?'F2':'F1'} ${size} Tf 0 g 1 0 0 1 ${tx.toFixed(2)} ${y.toFixed(2)} Tm (${pdfEscape(value)}) Tj ET`)}
function pdfLine(cmd,x1,y1,x2,y2,gray=.78,width=.6){cmd.push(`${gray} G ${width} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`)}
function pdfFillRect(cmd,x,y,w,h,gray=.94){cmd.push(`${gray} g ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f 0 g`)}
function pdfBuildDocument(streams){
const objects=[null,'<< /Type /Catalog /Pages 2 0 R >>',null,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
const kids=[];let next=5;
for(const item of streams){const stream=typeof item==='string'?item:item.content,width=item.width||841.89,height=item.height||595.28;const pageId=next++,contentId=next++;kids.push(`${pageId} 0 R`);const length=pdfBytes(stream).length;objects[pageId]=`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;objects[contentId]=`<< /Length ${length} >>\nstream\n${stream}\nendstream`}
objects[2]=`<< /Type /Pages /Count ${streams.length} /Kids [${kids.join(' ')}] >>`;
const parts=[pdfBytes('%PDF-1.4\n%âãÏÓ\n')],offsets=[0];let offset=parts[0].length;
for(let i=1;i<objects.length;i++){offsets[i]=offset;const bytes=pdfBytes(`${i} 0 obj\n${objects[i]}\nendobj\n`);parts.push(bytes);offset+=bytes.length}
const xrefOffset=offset;let xref=`xref\n0 ${objects.length}\n0000000000 65535 f \n`;for(let i=1;i<objects.length;i++)xref+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;xref+=`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
parts.push(pdfBytes(xref));return new Blob(parts,{type:'application/pdf'})
}

function reportDiffClass(v){return v<0?'red':v>0?'green':''}
function closeMobileReport(){$('mobileReport').classList.remove('open');$('mobileReport').setAttribute('aria-hidden','true');document.body.classList.remove('preview-open')}

function reportShell(title,subtitle,summary,table,type='day'){
const name=state.settings.employeeName||'Arbeitszeitnachweis',created=new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short'}).format(new Date()),periodText=String(subtitle||'').replace(/^Zeitraum:\s*/,''),signature=state.settings.reportSignature===false?'':`<div class="signatures"><div>Datum / Unterschrift Mitarbeiter</div><div>Datum / Bestätigung</div></div>`;
uiState.printReturnScreen=document.querySelector('.screen.active')?.id||'reports';
const report=$('printReport');
report.className=`print-report report-${type}`;
report.innerHTML=`<header><h1>${esc(name)}</h1><h2>${esc(title)}</h2><div class="meta"><span>${esc(subtitle)}</span><span>Erstellt: ${esc(created)}</span></div></header>${summary}${table}${signature}<footer class="report-footer"><span>Berichtszeitraum: ${esc(periodText)}</span><span>Erstellt: ${esc(created)}</span><span>App-Version ${esc(APP_VERSION)}</span></footer>`;
let pageStyle=$('dynamicPrintPage');
if(!pageStyle){pageStyle=document.createElement('style');pageStyle.id='dynamicPrintPage';document.head.appendChild(pageStyle)}
pageStyle.textContent=type==='day'?'@media print{@page{size:A4 portrait;margin:13mm}}':'@media print{@page{size:A4 landscape;margin:8mm}}';
$('printPreview').classList.add('open');$('printPreview').setAttribute('aria-hidden','false');document.body.classList.add('preview-open');$('printPreview').scrollTop=0;
}
function closePrintPreview(){$('printPreview').classList.remove('open');$('printPreview').setAttribute('aria-hidden','true');if(!$('mobileReport').classList.contains('open'))document.body.classList.remove('preview-open')}

function init(){
document.title=`Arbeitszeit PWA · Version ${APP_VERSION}`;
ensureHolidayYears();saveState();setTimeout(()=>{const reportConsistency=runReportConsistencyTests();try{window.__ARBEITSZEIT_REPORT_TESTS__=reportConsistency}catch(_e){}if(!reportConsistency.ok)console.error('V'+APP_VERSION+' Report-Konsistenzprüfung fehlgeschlagen',reportConsistency.failures)},0);
document.querySelectorAll('.tabbar button').forEach(b=>b.addEventListener('click',()=>showScreen(b.dataset.screen)));
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>setTimesView(b.dataset.view)));
document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>requestCloseModal(button.dataset.close)));
document.querySelectorAll('.modal').forEach(modal=>modal.addEventListener('click',event=>{if(event.target===modal)requestCloseModal(modal.id)}));
document.addEventListener('keydown',event=>{trapModalFocus(event);if(event.key==='Escape'){const open=topOpenModal();if(open)requestCloseModal(open.id)}});
bindPunchButton($('punchAction'));
$('todayAbsenceEdit').addEventListener('click',()=>openAbsenceEditorForDay(todayKey(),'day'));
$('quickAddBtn').addEventListener('click',()=>openQuickAdd(todayKey()));$('timesQuickAddBtn').addEventListener('click',()=>openQuickAdd(dateKey(uiState.cursorDate)));$('timesOpenWorkdays')?.addEventListener('click',openWorkdayIssues);
$('quickAbsenceStart').addEventListener('click',()=>openAbsenceManager(uiState.quickContextDate));document.querySelectorAll('[data-simple-absence]').forEach(button=>button.addEventListener('click',()=>openQuickAbsence(button.dataset.simpleAbsence,uiState.quickContextDate)));$('quickAbsenceExtent').addEventListener('change',updateQuickAbsenceConflict);$('quickAbsenceFrom').addEventListener('change',updateQuickAbsenceConflict);$('quickAbsenceTo').addEventListener('change',updateQuickAbsenceConflict);$('saveQuickAbsence').addEventListener('click',saveQuickAbsence);
['absenceType','absenceExtent','absenceConflictPolicy'].forEach(id=>$(id).addEventListener('change',updateAbsenceSummary));$('absenceFrom').addEventListener('change',onAbsenceFromChanged);$('absenceTo').addEventListener('change',onAbsenceToChanged);['focus','pointerdown','click'].forEach(eventName=>$('absenceTo').addEventListener(eventName,prepareAbsenceToPicker,{passive:true}));$('absenceNote').addEventListener('input',updateAbsenceSummary);$('saveAbsenceBtn').addEventListener('click',saveAbsence);$('deleteAbsenceDayBtn').addEventListener('click',()=>deleteAbsenceFromModal('day'));$('deleteAbsenceGroupBtn').addEventListener('click',()=>deleteAbsenceFromModal('group'));
$('headerWeekendToggle')?.addEventListener('change',event=>{state.settings.showWeekends=event.target.checked;saveState();if(uiState.currentView==='day')renderDayView(dateKey(uiState.cursorDate));else if(uiState.currentView==='week')renderWeekView(dateKey(uiState.cursorDate))});
$('cancelCommentBtn').addEventListener('click',cancelCommentEditor);$('applyCommentBtn').addEventListener('click',applyCommentEditor);
$('saveSingleEntry').addEventListener('click',saveSingleEntry);$('deleteSingleEntry').addEventListener('click',deleteSingleEntry);$('openFullDayFromEntry').addEventListener('click',openFullDayFromSingleEntry);$('singleEntryActual').addEventListener('input',event=>{$('singleEntryLogged').value=roundLogged(event.target.value,$('singleEntryType').value)});$('singleEntryType').addEventListener('change',()=>{if($('singleEntryActual').value)$('singleEntryLogged').value=roundLogged($('singleEntryActual').value,$('singleEntryType').value)});
$('dayReportBtn').addEventListener('click',()=>{const k=$('reportDay').value||todayKey();if(k>todayKey()){$('reportDay').value=todayKey();showToast('Tagesberichte sind nur bis heute möglich');return}dayReport(k)});
$('monthReportBtn').addEventListener('click',()=>openMobileReport('month'));$('timesContextReport').addEventListener('click',openContextReport);$('periodPickerClose87').addEventListener('click',()=>closeModal('periodPickerModal87'));$('periodApply87').addEventListener('click',applyPeriod87);$('periodDayApply87').addEventListener('click',jumpDay87);$('accountOpen86').addEventListener('click',openAccount86);$('accountBack86').addEventListener('click',closeAccount86);$('timesJumpDate').addEventListener('change',e=>openTimesDate(e.target.value));$('chartOpenPeriod').addEventListener('click',openChartPeriod);$('mobileReportBrowser').addEventListener('click',()=>showReportPresentation(uiState.mobilePresentation||currentMobilePresentation()));$('vacationAddNew').addEventListener('click',()=>{const y=Number($('vacationYear').value)||new Date().getFullYear();openNewAbsence('vacation',y===new Date().getFullYear()?todayKey():y===earliestYear()?TRACKING_START_DATE:y+'-01-01')});
$('yearReportBtn').addEventListener('click',()=>openMobileReport('year'));
$('chartMonthMode').addEventListener('click',()=>setChartMode('month'));$('chartYearMode').addEventListener('click',()=>setChartMode('year'));$('chartHistoryMode').addEventListener('click',()=>setChartMode('history'));$('chartYear').addEventListener('change',()=>{uiState.chartSelection=null;renderOvertimeChart()});
$('closeMobileReport').addEventListener('click',closeMobileReport);$('mobileReportPrev').addEventListener('click',()=>shiftMobileReport(-1));$('mobileReportNext').addEventListener('click',()=>shiftMobileReport(1));$('mobileReportPrint').addEventListener('click',printMobileReport);$('mobileReportShare').addEventListener('click',shareMobileReportPdf);$('closePrintPreview').addEventListener('click',closePrintPreview);$('printReportBtn').addEventListener('click',printCurrentReport);$('printBrowserBtn').addEventListener('click',()=>window.print());
$('shareBackupBtn').addEventListener('click',sharePackage);$('fallbackJsonBtn').addEventListener('click',()=>downloadFallbackFile('json'));$('fallbackExcelBtn').addEventListener('click',()=>downloadFallbackFile('excel'));$('fallbackJsonDownload')?.addEventListener('click',()=>downloadFallbackFile('json',false));$('fallbackExcelDownload')?.addEventListener('click',()=>downloadFallbackFile('excel',false));$('backupSuccessNo').addEventListener('click',cancelBackupSuccess);$('backupSuccessYes').addEventListener('click',confirmBackupSuccess);$('jsonRestoreBtn').addEventListener('click',()=>$('restoreFile').click());$('restoreFile').addEventListener('change',e=>restoreJSON(e.target.files[0]));
['employeeName','checkpointBalance','freeChristmasEve','freeNewYearsEve','todayWidgetEnabled','reportSignature'].forEach(id=>$(id).addEventListener('change',saveSettings));
$('openBookingSoundBtn').addEventListener('click',()=>openSettingsCard('sound'));
updateClock();setInterval(updateClock,1000);window.addEventListener('resize',()=>{if(document.body.classList.contains('today-fixed')){renderTodayCapture(dayObject(todayKey()));updateCountdown({allowCelebrate:false})}});document.addEventListener('visibilitychange',()=>{if(!document.hidden){uiState.widgetStatusKey=null;rolloverTick91(true);updateClock();renderWorkdayIssueIndicators();if(document.body.classList.contains('today-fixed'))updateCountdown()}});renderToday();
if('serviceWorker'in navigator&&location.protocol!=='file:'){navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{reg.update().catch(()=>{});document.addEventListener('visibilitychange',()=>{if(!document.hidden)reg.update().catch(()=>{})})}).catch(()=>{});const controlled=!!navigator.serviceWorker.controller;if(controlled)navigator.serviceWorker.addEventListener('controllerchange',()=>showToast('App-Update verfügbar. Änderungen speichern und App neu öffnen.'))}
}

/* Urlaubsverwaltung, Tagesauswahl und mobile Dialogkorrekturen */
function vacationEntitlements(){
  if(!state.settings.vacationEntitlements||typeof state.settings.vacationEntitlements!=='object')state.settings.vacationEntitlements={};
  return state.settings.vacationEntitlements;
}
function vacationEntitlementForYear(year){
  const raw=vacationEntitlements()[String(year)];
  return{days:raw?Math.max(0,Number(raw.days)||0):Number(year)>=2027?30:0,carryover:Math.max(0,Number(raw?.carryover)||0)};
}
function vacationRecordsForYear(year){
const prefix=`${year}-`,today=todayKey(),days=Object.values(state.days||{}).filter(d=>d.date?.startsWith(prefix)&&dayAbsenceCode(d)==='vacation').sort((a,b)=>a.date.localeCompare(b.date)),groups=[],byId=new Map();let legacy=null;
const canContinue=(prev,current)=>{if(!prev||absenceDuration(prev)!==absenceDuration(current)||normalizeNoteText(prev.absenceNote)!==normalizeNoteText(current.absenceNote)||String(prev.vacationQuotaSource||'')!==String(current.vacationQuotaSource||'')||absenceDuration(current)==='half')return false;let cursor=addDays(parseDateKey(prev.date),1);while(cursor<current.date&&scheduledTargetMinutes(cursor)===0)cursor=addDays(parseDateKey(cursor),1);return cursor===current.date};
for(const d of days){if(d.absenceGroupId){if(!byId.has(d.absenceGroupId)){const arr=[];byId.set(d.absenceGroupId,arr);groups.push(arr)}byId.get(d.absenceGroupId).push(d);legacy=null;continue}if(legacy&&canContinue(legacy.at(-1),d))legacy.push(d);else{legacy=[d];groups.push(legacy)}}
return groups.map((items,index)=>{const sorted=items.sort((a,b)=>a.date.localeCompare(b.date)),units=sorted.reduce((n,d)=>n+(absenceDuration(d)==='half'?0.5:1),0),takenUnits=sorted.filter(d=>d.date<=today).reduce((n,d)=>n+(absenceDuration(d)==='half'?0.5:1),0),plannedUnits=units-takenUnits,status=takenUnits&&plannedUnits?'mixed':plannedUnits?'planned':'taken';return{key:sorted[0].absenceGroupId||`legacy:${year}:${index}:${sorted[0].date}`,from:sorted[0].date,to:sorted.at(-1).date,units,takenUnits,plannedUnits,status,note:sorted.find(d=>normalizeNoteText(d.absenceNote))?.absenceNote||'',days:sorted}}).sort((a,b)=>a.from.localeCompare(b.from));
}
/* V5.91: annual leave rollover; derived allocations, explicit durable decisions. */
function carryReview91(year){return state.settings.vacationYearReviews91?.[String(year)]||null}
function validCarryDeadline91(year,date){return isDateKey(date)&&date>=year+'-01-01'&&date<=year+'-12-31'&&dateKey(parseDateKey(date))===date}
function carryDeadline91(year){const date=carryReview91(year)?.deadline;return validCarryDeadline91(year,date)?date:year+'-03-31'}
function carryUnits91(v){return typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=60&&Number.isInteger(v*2)}
function vacationAllocations91(year,ent=vacationEntitlementForYear(year)){
 const result={},days=Object.values(state.days||{}).filter(d=>d.date?.startsWith(year+'-')&&dayAbsenceCode(d)==='vacation').sort((a,b)=>a.date.localeCompare(b.date));
 let available=ent.carryover;
 for(const d of days){
  const units=absenceFraction(d);
  const carry=year>=2027?(d.date<=carryDeadline91(year)&&scheduledTargetMinutes(d.date)>0?Math.min(units,Math.max(0,available)):0):(legacyVacationQuota91(d,year)===('carryover-'+(year-1))?units:0);
  result[d.date]={carry,annual:units-carry};available-=carry;
 }
 return result;
}
function carryProposal91(year){
 const prev=vacationMetricsForYear(year-1);
 // Pre-2027 historical balances remain as documented. Later years exclude expired carry.
 const days=Math.max(0,prev.totalRemaining);
 const signature=JSON.stringify({year:year-1,ent:prev.ent,deadline:prev.deadline||null,unavailable:prev.unavailableCarry||0,days:prev.records.flatMap(r=>r.days.map(d=>[d.date,absenceFraction(d)])).sort((a,b)=>a[0].localeCompare(b[0]))});
 return {days,signature};
}
function carryStatus91(year,q=vacationMetricsForYear(year)){
 if(year<2027)return null;
 const review=carryReview91(year),proposal=carryProposal91(year),current=Number(todayKey().slice(0,4)),confirmed=!!review?.confirmedAt;
 return {confirmed,proposal,deadline:carryDeadline91(year),pending:year<=current&&!confirmed,changed:confirmed&&(review.sourceSignature!==proposal.signature||review.days!==q.ent.carryover),expiring:confirmed&&q.carryRemaining>0&&todayKey()<=q.deadline&&addDays(parseDateKey(todayKey()),30)>=q.deadline,expired:q.carryPending>0};
}
function saveVacationSettings91(change){
 const before=clone(state.settings);change();
 if(saveState())return true;state.settings=before;calculationCache=null;calculationRevision++;return false;
}
function recordCarry91(year,days,deadline,signature){
 if(!Number.isInteger(year)||year<2027||year>Number(todayKey().slice(0,4))||!carryUnits91(days)||!validCarryDeadline91(year,deadline))return false;
 const proposal=carryProposal91(year);if(proposal.signature!==signature)return false;
 const old=carryReview91(year),ent=vacationEntitlementForYear(year);
 if(old?.confirmedAt&&old.days===days&&old.deadline===deadline&&old.sourceSignature===signature&&ent.carryover===days)return true;
 return saveVacationSettings91(()=>{
  state.settings.vacationYearReviews91={...(state.settings.vacationYearReviews91||{}),[year]:{days,deadline,sourceSignature:signature,proposedDays:proposal.days,confirmedAt:new Date().toISOString()}};
  vacationEntitlements()[year]={...ent,carryover:days};
 });
}
function expirySignature91(year,q){return JSON.stringify({deadline:q.deadline,carryover:q.ent.carryover,unused:q.unavailableCarry,allocations:Object.entries(q.allocations||{}).filter(([,v])=>v.carry>0).map(([k,v])=>[k,v.carry])})}
function recordCarryExpiry91(year,signature){
 const q=vacationMetricsForYear(year),review=carryReview91(year);
 if(!review?.confirmedAt||!q.carryPending||todayKey()<=q.deadline||expirySignature91(year,q)!==signature)return false;
 return saveVacationSettings91(()=>{state.settings.vacationYearReviews91[year]={...review,expiry:{days:q.carryPending,signature,confirmedAt:new Date().toISOString()}}});
}
let rollover91={date:null,promptedYear:null,notifiedDate:null,ready:false,context:null};
function openCarryReview91(year=Number(todayKey().slice(0,4))){
 if(year<2027||year>Number(todayKey().slice(0,4)))return;
 const q=vacationMetricsForYear(year),status=carryStatus91(year,q),old=carryReview91(year);
 rollover91.promptedYear=year;rollover91.context={year,signature:status.proposal.signature};
 $('carryTitle91').textContent='Urlaubsübertrag '+year;$('carryContext91').textContent=(year-1)+' / '+year;
 $('carryProposal91').textContent=formatVacationDays(status.proposal.days);
 $('carryDays91').value=String(old?.confirmedAt?q.ent.carryover:status.proposal.days);
 $('carryDeadline91').min=year+'-01-01';$('carryDeadline91').max=year+'-12-31';$('carryDeadline91').value=q.deadline;
 $('carryAnnual91').textContent=formatVacationDays(q.ent.days);
 $('carryExplanation91').textContent=status.changed?'Der Vorjahresstand wurde nach der Bestätigung geändert. Bitte den Übertrag erneut prüfen.':status.expired?'Die Frist ist abgelaufen. Nicht genutzter Übertrag steht zur Prüfung, nicht zur Planung bereit. Du kannst die Frist korrigieren oder den Verfall ausdrücklich bestätigen.':'Bitte bestätige den Resturlaub des Vorjahres. Bis zur Frist wird er vorrangig verwendet.';
 $('carryExpiry91').hidden=!status.expired||!status.confirmed;$('carryExpiry91').textContent='Verfall von '+formatVacationDays(q.carryPending)+' bestätigen';
 $('carryError91').hidden=true;updateCarryPreview91();openModal('carryModal91');
}
function updateCarryPreview91(){
 const year=rollover91.context?.year;if(!year)return;const raw=$('carryDays91').value,days=Number(raw);
 $('carryTotal91').textContent=raw!==''&&carryUnits91(days)?formatVacationDays(vacationEntitlementForYear(year).days+days):'–';
}
function confirmCarry91(){
 const c=rollover91.context;if(!c)return;
 const raw=$('carryDays91').value,days=Number(raw),deadline=$('carryDeadline91').value;
 if(raw===''||!recordCarry91(c.year,days,deadline,c.signature)){
  const e=$('carryError91');e.textContent='Übertrag nicht gespeichert. Bitte Tage, Frist und aktuellen Vorjahresstand prüfen. Bei verändertem Vorjahresstand Dialog neu öffnen.';e.hidden=false;return;
 }
 closeModal('carryModal91');rollover91.context=null;refreshAllDerivedViews();renderVacationOverview();showToast('Urlaubsübertrag '+c.year+' bestätigt. JSON-Sicherung empfohlen.');
}
function confirmCarryExpiry91(){
 const y=rollover91.context?.year;if(!y)return;const q=vacationMetricsForYear(y),sig=expirySignature91(y,q);
 showInlineModalConfirm('carryModal91','Verfall bestätigen?',formatVacationDays(q.carryPending)+' nicht genutzter Übertrag werden als verfallen vermerkt. Der ursprüngliche Anspruch bleibt dokumentiert.','Bestätigen',()=>{
  if(!recordCarryExpiry91(y,sig)){const e=$('carryError91');e.textContent='Verfall konnte nicht gespeichert werden. Bitte erneut prüfen.';e.hidden=false;return}
  closeModal('carryModal91');rollover91.context=null;refreshAllDerivedViews();renderVacationOverview();showToast('Verfall bestätigt. JSON-Sicherung empfohlen.');
 });
}
function carryNotice91(year,q){
 if(year<2027)return '';
 const st=carryStatus91(year,q),lines=[];
 if(st.pending)lines.push('Übertrag '+(year-1)+' noch nicht bestätigt · Vorschlag '+formatVacationDays(st.proposal.days));
 if(year>Number(todayKey().slice(0,4)))lines.push('Planung · Übertrag wird ab 01.01.'+year+' bestätigt (Vorschlag '+formatVacationDays(st.proposal.days)+')');
 if(st.changed)lines.push('Vorjahresstand geändert – bestätigten Übertrag prüfen');
 if(st.confirmed&&q.ent.carryover>0)lines.push('Übertrag bis '+formatDate(st.deadline,{day:'2-digit',month:'2-digit',year:'numeric'})+(st.expiring?' · Frist endet bald':''));
 if(st.expired)lines.push(formatVacationDays(q.carryPending)+' nach Fristablauf zur Prüfung; nicht verfügbar');
 if(q.carryForfeited)lines.push(formatVacationDays(q.carryForfeited)+' Verfall bestätigt');
 const action=year<=Number(todayKey().slice(0,4))?'<button type="button" class="carry-action91" onclick="openCarryReview91('+year+')">'+(st.pending?'Übertrag bestätigen':st.expired||st.changed?'Übertrag prüfen':'Übertrag / Frist bearbeiten')+' ›</button>':'';
 return '<div class="carry-notice91 '+(st.pending||st.changed||st.expiring||st.expired?'attention':'')+'">'+lines.map(t=>'<p>'+esc(t)+'</p>').join('')+action+'</div>';
}
function rolloverTick91(resume=false){
 if(!rollover91.ready)return;
 const date=todayKey(),year=Number(date.slice(0,4)),previous=rollover91.date;
 if(resume)rollover91.promptedYear=null;
 if(previous&&previous!==date){
  rollover91.date=date;calculationCache=null;calculationRevision++;
  if(previous.slice(0,4)!==date.slice(0,4)){
   const original=clone(state.days);
   if(ensureHolidayYears()&&!saveState()){state.days=original;calculationCache=null;calculationRevision++}
   if($('vacationYear'))$('vacationYear').value=String(year);
  }
  if(dateKey(uiState.cursorDate)===previous)uiState.cursorDate=parseDateKey(date);
  refreshAllDerivedViews();
 }
 rollover91.date=date;
 if(year<2027||document.hidden||document.querySelector('.modal.open')||$('mobileReport')?.classList.contains('open'))return;
 // Do not interrupt seed unlock, unsaved editors, or a full-screen report.
 if(!carryReview91(year)?.confirmedAt){if(rollover91.promptedYear!==year)openCarryReview91(year);return}
 if(rollover91.notifiedDate!==date){
  rollover91.notifiedDate=date;
  const q=vacationMetricsForYear(year),st=carryStatus91(year,q);
  if(st.changed)showToast('Vorjahresurlaub geändert. Bitte Übertrag unter Urlaub prüfen.');
  else if(st.expired)showToast(formatVacationDays(q.carryPending)+' Resturlaub nach Fristablauf zur Prüfung. Siehe Urlaub.');
  else if(st.expiring)showToast(formatVacationDays(q.carryRemaining)+' Resturlaub bis '+formatDate(q.deadline,{day:'2-digit',month:'2-digit',year:'numeric'})+'. Siehe Urlaub.');
 }
}

function vacationMetricsForYear(year){
const records=vacationRecordsForYear(year),ent=vacationEntitlementForYear(year),prev=year-1,months=Array.from({length:12},(_,month)=>({month,taken:0,planned:0,total:0}));
const allocations=vacationAllocations91(year,ent);
let taken=0,planned=0,carryTaken=0,carryPlanned=0,annualTaken=0,annualPlanned=0;
for(const record of records){
  taken+=record.takenUnits;planned+=record.plannedUnits;
  for(const day of record.days){
    const units=absenceFraction(day),isPlanned=day.date>todayKey(),month=Number(day.date.slice(5,7))-1,carry=allocations[day.date]?.carry||0,annual=units-carry;
    if(month>=0&&month<12){if(isPlanned)months[month].planned+=units;else months[month].taken+=units;months[month].total+=units}
    if(isPlanned){carryPlanned+=carry;annualPlanned+=annual}else{carryTaken+=carry;annualTaken+=annual}
  }
}
const total=ent.days+ent.carryover,carryUsed=carryTaken+carryPlanned,annualUsed=annualTaken+annualPlanned,rawCarry=ent.carryover-carryUsed,deadline=year>=2027?carryDeadline91(year):null,unavailableCarry=deadline&&todayKey()>deadline?Math.max(0,rawCarry):0;
const q={deadline,ent,unavailableCarry,allocations};const expiry=carryReview91(year)?.expiry,carryForfeited=expiry?.signature===expirySignature91(year,q)&&expiry?.days===unavailableCarry?unavailableCarry:0,carryPending=unavailableCarry-carryForfeited,totalRemaining=total-carryUsed-annualUsed-unavailableCarry;
let cumulativeUsed=0;for(const month of months){cumulativeUsed+=month.total;month.remainingAfter=total-cumulativeUsed-(deadline&&dateKey(new Date(year,month.month+1,0,12))>deadline?Math.max(0,rawCarry):0)}
return{records,ent,total,taken,planned,used:taken+planned,remaining:totalRemaining,months,carryTaken,carryPlanned,annualTaken,annualPlanned,carryUsed,annualUsed,carryRemaining:rawCarry-unavailableCarry,annualRemaining:ent.days-annualUsed,totalRemaining,deadline,unavailableCarry,carryForfeited,carryPending,allocations};
}
function formatVacationDays(v){return Number(v).toLocaleString('de-DE',{minimumFractionDigits:Number(v)%1?1:0,maximumFractionDigits:1})+' Tage'}


function openVacationEntitlement(year=Number($('vacationYear')?.value)||new Date().getFullYear()){
  const sel=$('vacationEntitlementYear');sel.innerHTML=vacationYearOptions().map(y=>`<option value="${y}">${y}</option>`).join('');sel.value=String(year);loadVacationEntitlementFields();openModal('vacationEntitlementModal');
}
function loadVacationEntitlementFields(){const y=Number($('vacationEntitlementYear').value),e=vacationEntitlementForYear(y);$('vacationCarryoverDays').readOnly=y>=2027;if($('carrySettingsHint91'))$('carrySettingsHint91').hidden=y<2027;$('vacationEntitlementDays').value=Number.isFinite(Number(e.days))?String(e.days):'0';$('vacationCarryoverDays').value=Number.isFinite(Number(e.carryover))?String(e.carryover):'0';updateVacationEntitlementSummary()}
function updateVacationEntitlementSummary(){const d=Math.max(0,Number($('vacationEntitlementDays').value)||0),c=Math.max(0,Number($('vacationCarryoverDays').value)||0);$('vacationEntitlementSummary').innerHTML=`<span>Verfügbarer Gesamtanspruch</span><strong>${formatVacationDays(d+c)}</strong>`}
function saveVacationEntitlement(){const y=Number($('vacationEntitlementYear').value),days=Number($('vacationEntitlementDays').value),carry=Number($('vacationCarryoverDays').value);if(!Number.isFinite(days)||days<0||days>60||!Number.isFinite(carry)||carry<0||carry>60){showToast('Urlaubsanspruch prüfen');return}if(!carryUnits91(days)||!carryUnits91(carry)||$('vacationEntitlementDays').value==='') {showToast('Bitte halbe oder ganze Urlaubstage eingeben.');return}if(!saveVacationSettings91(()=>{vacationEntitlements()[String(y)]={days,carryover:y>=2027?vacationEntitlementForYear(y).carryover:carry}}))return;closeModal('vacationEntitlementModal');renderVacationOverview();renderSettings();showToast(`Urlaubsanspruch ${y} gespeichert`)}

/* Vereinheitlichte Urlaubs- und Bedienlogik */
function formatVacationNumber(value){return Number(value||0).toLocaleString('de-DE',{minimumFractionDigits:Number(value)%1?1:0,maximumFractionDigits:1})}
function openAbsenceManager(date=todayKey()){const d=dayObject(date);if(d.absence)openAbsenceEditorForDay(date,d.absenceGroupId&&absenceGroupDays(d.absenceGroupId).length>1?'group':'day');else openNewAbsence('vacation',date)}
function syncAbsenceExistingNotice(){const notice=$('absenceExistingNotice'),date=$('absenceFrom').value,d=dayObject(date),editingDates=new Set(uiState.absenceEditorContext?.originalDates||[]),existing=!!(date&&d.absence&&!editingDates.has(date));notice.hidden=!existing;if(existing)$('absenceExistingText').textContent=`${d.absence}${absenceDuration(d)==='half'?' (halber Tag)':''} am ${formatDate(date,{day:'2-digit',month:'2-digit',year:'numeric'})} ist bereits eingetragen.`}
function loadExistingAbsenceFromForm(){const date=$('absenceFrom').value,d=dayObject(date);if(!d.absence)return;openAbsenceEditorForDay(date,d.absenceGroupId&&absenceGroupDays(d.absenceGroupId).length>1?'group':'day')}
function vacationMonthRange(year,month){return{from:`${year}-${pad(month+1)}-01`,to:dateKey(new Date(year,month+1,0,12))}}
function vacationRecordLabel(record){return record.from===record.to?formatDate(record.from,{day:'2-digit',month:'2-digit',year:'numeric'}):`${formatDate(record.from,{day:'2-digit',month:'2-digit',year:'numeric'})}–${formatDate(record.to,{day:'2-digit',month:'2-digit',year:'numeric'})}`}

function openVacationManagerView(year=Number($('vacationYear')?.value)||new Date().getFullYear()){const sel=$('vacationManagerYear');sel.innerHTML=vacationYearOptions().map(y=>`<option value="${y}">${y}</option>`).join('');sel.value=String(year);renderVacationManager();openModal('vacationManagerModal')}



/* Einheitliche Ein-Karten-Navigation und kompakte Einstellungen */

function cleanDayCardDraft(value){
  const out=clone(value||{});delete out.__deleteAll;return out;
}
function dayCardIsDirty(){
  if(!uiState.dayCardDraft||!uiState.dayCardOriginal)return false;
  return JSON.stringify(cleanDayCardDraft(uiState.dayCardDraft))!==JSON.stringify(cleanDayCardDraft(uiState.dayCardOriginal))||!!uiState.dayCardDraft.__deleteAll;
}
function dayCardFormSnapshot(){
  const view=uiState.dayCardCurrent?.view;
  if(view==='entry')return JSON.stringify({type:$('dayEntryType')?.value||'',actual:$('dayEntryActual')?.value||'',logged:$('dayEntryLogged')?.value||''});
  if(view==='pause')return JSON.stringify({pause:$('dayPauseMinutes')?.value||''});
  if(view==='absence')return JSON.stringify({type:$('dayAbsenceType')?.value||'',extent:$('dayAbsenceExtent')?.value||'',note:$('dayAbsenceNote')?.value||''});
  if(view==='comment')return JSON.stringify({note:$('dayCommentText')?.value||''});
  return'';
}

function captureDayCardLegacyForm(){
  const view=uiState.dayCardCurrent?.view;
  if(view==='entry')return{type:$('dayEntryType')?.value||'',actual:$('dayEntryActual')?.value||'',logged:$('dayEntryLogged')?.value||''};
  if(view==='pause')return{pause:$('dayPauseMinutes')?.value||''};
  if(view==='absence')return{type:$('dayAbsenceType')?.value||'',extent:$('dayAbsenceExtent')?.value||'',note:$('dayAbsenceNote')?.value||''};
  if(view==='comment')return{note:$('dayCommentText')?.value||''};
  return null;
}
function restoreDayCardLegacyForm(data){
  if(!data)return;
  requestAnimationFrame(()=>{
    if($('dayEntryType'))$('dayEntryType').value=data.type;
    if($('dayEntryActual'))$('dayEntryActual').value=data.actual;
    if($('dayEntryLogged'))$('dayEntryLogged').value=data.logged;
    if($('dayPauseMinutes'))$('dayPauseMinutes').value=data.pause;
    if($('dayAbsenceType'))$('dayAbsenceType').value=data.type;
    if($('dayAbsenceExtent'))$('dayAbsenceExtent').value=data.extent;
    if($('dayAbsenceNote'))$('dayAbsenceNote').value=data.note;
    if($('dayCommentText'))$('dayCommentText').value=data.note;
    uiState.dayCardFormBaseline=dayCardFormSnapshot();
  });
}

function dayCardSetFooter(html){
  $('dayCardFooter').innerHTML=html;
}
function dayCardBack(force=false){
  if(!force&&dayCardSubviewDirty()){
    dayCardAskConfirm({title:'Eingaben verwerfen?',message:'Die noch nicht übernommenen Eingaben dieser Ansicht gehen verloren.',confirmLabel:'Verwerfen',onConfirm:()=>dayCardBack(true)});return;
  }
  uiState.dayCardCurrent=uiState.dayCardStack.pop()||{view:'overview',params:{}};renderDayCard();
}
function dayCardAskConfirm({title,message,confirmLabel='Bestätigen',cancelLabel='Abbrechen',danger=true,onConfirm}){
  uiState.dayCardConfirmState={title,message,confirmLabel,cancelLabel,danger,onConfirm,returnCurrent:uiState.dayCardCurrent,returnStack:[...uiState.dayCardStack],form:captureDayCardForm()};
  uiState.dayCardCurrent={view:'confirm',params:{}};renderDayCard();
}
function dayCardCancelConfirm(){
  const state=uiState.dayCardConfirmState;if(!state)return;uiState.dayCardConfirmState=null;uiState.dayCardCurrent=state.returnCurrent;uiState.dayCardStack=state.returnStack;uiState.dayCardRestoreForm=state.form;renderDayCard();
}
function dayCardProceedConfirm(){
  const state=uiState.dayCardConfirmState;if(!state)return;
  uiState.dayCardConfirmState=null;
  uiState.dayCardCurrent=state.returnCurrent||{view:'overview',params:{}};
  uiState.dayCardStack=Array.isArray(state.returnStack)?state.returnStack:[];
  state.onConfirm?.();
}

function nextBookingActionMeta(entries=[]){
  if(!entries.length)return{type:'in',title:'Kommen hinzufügen',subtitle:'Erste Buchung des Arbeitsblocks'};
  if(entries.at(-1)?.type==='in')return{type:'out',title:'Gehen ergänzen',subtitle:'Offenen Arbeitsblock abschließen'};
  return{type:'in',title:'Weiteren Arbeitsblock hinzufügen',subtitle:'Mit einer weiteren Kommen-Buchung beginnen'};
}
function renderDayConfirm(){
  const state=uiState.dayCardConfirmState;$('dayCardBody').innerHTML=`<div class="unified-confirm-state"><div class="unified-confirm-icon ${state?.danger?'danger':''}" aria-hidden="true">${state?.danger?'!':'✓'}</div><p>${esc(state?.message||'')}</p></div>`;
  dayCardSetFooter(`<button type="button" class="cancel" id="dayConfirmCancel">${esc(state?.cancelLabel||'Abbrechen')}</button><button type="button" class="${state?.danger?'danger-button':'save'}" id="dayConfirmProceed">${esc(state?.confirmLabel||'Bestätigen')}</button>`);$('dayConfirmCancel').addEventListener('click',dayCardCancelConfirm);$('dayConfirmProceed').addEventListener('click',dayCardProceedConfirm);uiState.dayCardFormBaseline='';
}
function requestDayCardClose(){
  if(uiState.dayCardCurrent.view==='confirm'){dayCardCancelConfirm();return}
  const dirty=dayCardIsDirty()||dayCockpitPendingDirty();if(dirty){dayCardAskConfirm({title:'Änderungen verwerfen?',message:'Alle noch nicht mit „Tag speichern“ gesicherten Änderungen gehen verloren.',confirmLabel:'Änderungen verwerfen',cancelLabel:'Weiter bearbeiten',onConfirm:()=>{uiState.dayCardDraft=null;uiState.dayCardOriginal=null;closeModal('dayModal')}});return}
  uiState.dayCardDraft=null;uiState.dayCardOriginal=null;closeModal('dayModal');
}

function effectiveTargetRuleToday(){return effectiveRule(normalizeTargetRules(state.settings.targetRules),todayKey())||{from:TRACKING_START_DATE,minutes:BASE_TARGET_MINUTES}}
function effectiveRegionRuleToday(){return effectiveRule(normalizeHolidayRegionRules(state.settings.holidayRegionRules),todayKey())||{from:TRACKING_START_DATE,region:'HE'}}

function saveSettings(){
  const startBalance=parseSignedTime($('checkpointBalance').value);if(startBalance===null){showToast('Startwert im Format +HH:MM mit Minuten von 00 bis 59 eingeben');$('checkpointBalance').value=formatDuration(state.settings.startBalanceMinutes||0);return}
  state.settings.employeeName=$('employeeName').value.trim();state.settings.startBalanceMinutes=startBalance;state.settings.trackingStartDate=TRACKING_START_DATE;state.settings.calculationVersion=CALCULATION_VERSION;state.settings.freeChristmasEve=$('freeChristmasEve').checked;state.settings.freeNewYearsEve=$('freeNewYearsEve').checked;state.settings.todayWidgetEnabled=$('todayWidgetEnabled').checked;state.settings.reportSignature=$('reportSignature').checked;state.settings.targetMinutes=targetMinutesFromSettings(todayKey(),state.settings);state.settings.holidayRegion=holidayRegionFromSettings(todayKey(),state.settings);ensureHolidayYears();saveState();refreshAllDerivedViews();if(!state.settings.todayWidgetEnabled)stopConfetti();showToast('Einstellungen gespeichert');
}
function settingsCardDirty(){const snap=settingsCardFormSnapshot();return !!snap&&!!uiState.settingsCardBaseline&&snap!==uiState.settingsCardBaseline}
function openSettingsCard(view){uiState.settingsCardView=view;uiState.settingsCardConfirmState=null;openModal('settingsModal');renderSettingsCard()}
function settingsCardFooter(html){$('settingsCardFooter').innerHTML=html}

function renderSettingsTarget(){
  const current=effectiveTargetRuleToday();$('settingsModalTitle').textContent='Sollzeit bearbeiten';$('settingsModalContext').textContent=`Aktuell ${formatDuration(current.minutes,{signed:false})} h seit ${formatDate(current.from,{day:'2-digit',month:'2-digit',year:'numeric'})}`;
  $('settingsCardBody').innerHTML=`<div class="unified-form"><div class="field"><label for="settingsTargetHours">Neue Sollzeit</label><div class="native-input-shell"><input id="settingsTargetHours" type="time" value="${clockFromMinutes(current.minutes)}"></div></div><div class="field"><label for="settingsTargetFrom">Gültig ab</label><div class="native-input-shell"><input id="settingsTargetFrom" type="date" min="${TRACKING_START_DATE}" value="${todayKey()}"></div></div><div id="settingsCardError" class="unified-inline-error" hidden role="alert"></div><div class="unified-rule-note"><b>Historische Grundregel</b><p>Seit dem 01.11.2022 beträgt die Grundsollzeit verbindlich 7:48 Stunden (39 Wochenstunden bei fünf Arbeitstagen). Eine neue Sollzeit gilt erst ab dem ausdrücklich gewählten Datum.</p></div></div>`;
  settingsCardFooter('<button type="button" class="cancel" id="settingsTargetCancel">Abbrechen</button><button type="button" class="save" id="settingsTargetApply">Übernehmen</button>');$('settingsTargetCancel').addEventListener('click',requestSettingsCardClose);$('settingsTargetApply').addEventListener('click',applyTargetRule);uiState.settingsCardBaseline=settingsCardFormSnapshot();
}
function renderSettingsRegion(){
  const current=effectiveRegionRuleToday(),options=Object.entries(HOLIDAY_REGIONS).map(([key,label])=>`<option value="${key}" ${key===current.region?'selected':''}>${esc(label)}</option>`).join('');$('settingsModalTitle').textContent='Bundesland bearbeiten';$('settingsModalContext').textContent=`Aktuell ${HOLIDAY_REGIONS[current.region]} seit ${formatDate(current.from,{day:'2-digit',month:'2-digit',year:'numeric'})}`;
  $('settingsCardBody').innerHTML=`<div class="unified-form"><div class="field"><label for="settingsRegionValue">Bundesland</label><select id="settingsRegionValue">${options}</select></div><div class="field"><label for="settingsRegionFrom">Gültig ab</label><div class="native-input-shell"><input id="settingsRegionFrom" type="date" min="${TRACKING_START_DATE}" value="${todayKey()}"></div></div><div id="settingsCardError" class="unified-inline-error" hidden role="alert"></div><div class="unified-rule-note"><b>Feiertagsberechnung</b><p>Gesetzliche Feiertage werden vollständig offline aus dem ab diesem Datum gültigen Bundesland abgeleitet. Betriebliche Feiertage bleiben unabhängig davon erhalten. Frühere Zeiträume werden nicht verändert.</p></div></div>`;
  settingsCardFooter('<button type="button" class="cancel" id="settingsRegionCancel">Abbrechen</button><button type="button" class="save" id="settingsRegionApply">Übernehmen</button>');$('settingsRegionCancel').addEventListener('click',requestSettingsCardClose);$('settingsRegionApply').addEventListener('click',applyHolidayRegionRule);uiState.settingsCardBaseline=settingsCardFormSnapshot();
}

function renderSettingsBalance(){
  $('settingsModalTitle').textContent='Startwert Zeitkonto';$('settingsModalContext').textContent=`Gültig am ${formatDate(TRACKING_START_DATE,{day:'2-digit',month:'2-digit',year:'numeric'})}`;
  $('settingsCardBody').innerHTML=`<div class="unified-form"><div class="field"><label for="settingsStartBalance">Startwert</label><input id="settingsStartBalance" inputmode="text" value="${formatDuration(state.settings.startBalanceMinutes||0)}" placeholder="+00:00"></div><div id="settingsCardError" class="unified-inline-error" hidden role="alert"></div><div class="unified-rule-note critical-setting-note"><b>Kritische Einstellung</b><p>Eine Änderung verschiebt das gesamte Zeitkonto ab dem Beginn der Zeiterfassung. Prüfe den Wert sorgfältig.</p></div></div>`;
  settingsCardFooter('<button type="button" class="cancel" id="settingsBalanceCancel">Abbrechen</button><button type="button" class="save" id="settingsBalanceApply">Startwert ändern</button>');
  $('settingsBalanceCancel').addEventListener('click',requestSettingsCardClose);$('settingsBalanceApply').addEventListener('click',applyStartBalance);uiState.settingsCardBaseline=settingsCardFormSnapshot();
}
function applyStartBalance(){
  const value=parseSignedTime($('settingsStartBalance').value),err=$('settingsCardError');if(value===null){err.hidden=false;err.textContent='Startwert im Format +HH:MM oder -HH:MM eingeben.';return}
  if(value===Number(state.settings.startBalanceMinutes||0)){showToast('Der Startwert ist unverändert');closeModal('settingsModal');return}
  settingsAskConfirm({title:'Startwert wirklich ändern?',message:`Das gesamte Zeitkonto wird um die Differenz zum bisherigen Startwert verschoben. Neuer Startwert: ${formatDuration(value)}.`,confirmLabel:'Verbindlich ändern',returnView:'balance',form:{balance:$('settingsStartBalance').value},danger:true,onConfirm:()=>{state.settings.startBalanceMinutes=value;saveState();refreshAllDerivedViews();renderSettings();closeModal('settingsModal');showToast('Startwert Zeitkonto geändert')}})
}
function renderSettingsOffline(){
  $('settingsModalTitle').textContent='Offline-Nutzung';$('settingsModalContext').textContent='Installation und lokaler Datenspeicher';$('settingsCardBody').innerHTML='<div class="unified-info-state"><h3>Vollständig offline nutzbar</h3><p>Die App speichert Arbeitszeitdaten ausschließlich lokal auf diesem Gerät. In Safari kann sie über „Teilen“ und „Zum Home-Bildschirm“ installiert werden. Für Erfassung, Auswertung, PDF, JSON und Excel ist keine Internetverbindung erforderlich.</p><p>Bestehende Daten werden über den unveränderten lokalen Speicherschlüssel weiterverwendet.</p></div>';settingsCardFooter('<button type="button" class="cancel single-footer-action" id="settingsOfflineClose">Schließen</button>');$('settingsOfflineClose').addEventListener('click',()=>closeModal('settingsModal'));uiState.settingsCardBaseline='';
}
function settingsAskConfirm({title,message,confirmLabel='Übernehmen',onConfirm,returnView,form,danger=false}){
  uiState.settingsCardConfirmState={title,message,confirmLabel,onConfirm,returnView,form,danger};uiState.settingsCardView='confirm';renderSettingsCard();
}
function renderSettingsConfirm(){
  const state=uiState.settingsCardConfirmState;$('settingsModalTitle').textContent=state.title;$('settingsModalContext').textContent='Bitte bewusst bestätigen';$('settingsCardBody').innerHTML=`<div class="unified-confirm-state"><div class="unified-confirm-icon ${state.danger?'danger':''}" aria-hidden="true">!</div><p>${esc(state.message)}</p></div>`;settingsCardFooter(`<button type="button" class="cancel" id="settingsConfirmCancel">Abbrechen</button><button type="button" class="${state.danger?'danger-button':'save'}" id="settingsConfirmProceed">${esc(state.confirmLabel)}</button>`);$('settingsConfirmCancel').addEventListener('click',()=>{uiState.settingsCardView=state.returnView;uiState.settingsCardRestoreForm=state.form;uiState.settingsCardConfirmState=null;renderSettingsCard()});$('settingsConfirmProceed').addEventListener('click',()=>{const fn=state.onConfirm;uiState.settingsCardConfirmState=null;fn?.()});uiState.settingsCardBaseline='';
}

function commitTargetRule(from,newMinutes){
  state.settings.targetRules=upsertEffectiveRule(normalizeTargetRules(state.settings.targetRules),{from,minutes:newMinutes});state.settings.targetMinutes=targetMinutesFromSettings(todayKey(),state.settings);saveState();refreshAllDerivedViews();renderSettings();closeModal('settingsModal');showToast(`Sollzeit ab ${formatDate(from,{day:'2-digit',month:'2-digit',year:'numeric'})} gespeichert`);
}
function applyTargetRule(){
  const from=$('settingsTargetFrom')?.value,value=$('settingsTargetHours')?.value,newMinutes=minutes(value),error=$('settingsCardError');
  if(!isDateKey(from)||from<TRACKING_START_DATE){if(error){error.hidden=false;error.textContent='Gültigkeitsdatum ab 01.11.2022 wählen.'}else showToast('Gültigkeitsdatum prüfen');return}
  if(!isClock(value)||newMinutes<=0){if(error){error.hidden=false;error.textContent='Gültige tägliche Sollzeit eingeben.'}else showToast('Sollzeit prüfen');return}
  if(from===TRACKING_START_DATE&&newMinutes!==BASE_TARGET_MINUTES){error.hidden=false;error.textContent='Die verbindliche Grundsollzeit ab 01.11.2022 bleibt 7:48 Stunden. Wähle für eine spätere Änderung ein späteres Gültigkeitsdatum.';return}
  const exact=normalizeTargetRules(state.settings.targetRules).some(r=>r.from===from&&r.minutes===newMinutes);if(exact){error.hidden=false;error.textContent='Diese Sollzeitregel besteht bereits.';return}
  const form={hours:value,from},message=`Sollzeit ab ${formatDate(from,{day:'2-digit',month:'2-digit',year:'numeric'})} auf ${formatDuration(newMinutes,{signed:false})} Stunden ändern? Frühere Zeiträume bleiben unverändert.`;
  if(from<=todayKey()){settingsAskConfirm({title:'Rückwirkende Sollzeit bestätigen',message,confirmLabel:'Sollzeit übernehmen',returnView:'target',form,onConfirm:()=>commitTargetRule(from,newMinutes)});return}commitTargetRule(from,newMinutes);
}
function commitRegionRule(from,region){
  state.settings.holidayRegionRules=upsertEffectiveRule(normalizeHolidayRegionRules(state.settings.holidayRegionRules),{from,region});state.settings.holidayRegion=holidayRegionFromSettings(todayKey(),state.settings);ensureHolidayYears(Number(from.slice(0,4)),new Date().getFullYear()+1);saveState();refreshAllDerivedViews();renderSettings();closeModal('settingsModal');showToast(`Feiertagsregion ab ${formatDate(from,{day:'2-digit',month:'2-digit',year:'numeric'})} gespeichert`);
}
function applyHolidayRegionRule(){
  const from=$('settingsRegionFrom')?.value,region=$('settingsRegionValue')?.value,error=$('settingsCardError');
  if(!isDateKey(from)||from<TRACKING_START_DATE||!HOLIDAY_REGIONS[region]){if(error){error.hidden=false;error.textContent='Bundesland und Gültigkeitsdatum prüfen.'}else showToast('Bundeslandregel prüfen');return}
  if(from===TRACKING_START_DATE&&region!=='HE'){error.hidden=false;error.textContent='Der verbindliche Ausgangswert ab 01.11.2022 bleibt Hessen. Wähle für einen späteren Wechsel ein späteres Gültigkeitsdatum.';return}
  const exact=normalizeHolidayRegionRules(state.settings.holidayRegionRules).some(r=>r.from===from&&r.region===region);if(exact){error.hidden=false;error.textContent='Diese Bundeslandregel besteht bereits.';return}
  const form={region,from},message=`Bundesland ab ${formatDate(from,{day:'2-digit',month:'2-digit',year:'numeric'})} auf ${HOLIDAY_REGIONS[region]} ändern? Gesetzliche Feiertage und Zeitkonto werden erst ab diesem Datum neu berechnet.`;
  if(from<=todayKey()){settingsAskConfirm({title:'Rückwirkendes Bundesland bestätigen',message,confirmLabel:'Bundesland übernehmen',returnView:'region',form,onConfirm:()=>commitRegionRule(from,region)});return}commitRegionRule(from,region);
}

function restoreJSON(file){
  if(!file)return;const reader=new FileReader();reader.onload=()=>{try{
    uiState.pendingRestoreResult=validateBackupEnvelope(JSON.parse(reader.result));const stamp=uiState.pendingRestoreResult.meta.exportedAt?new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short'}).format(new Date(uiState.pendingRestoreResult.meta.exportedAt)):'unbekannt';
    $('restoreConfirmBody').innerHTML=`<div class="restore-summary"><div><span>Sicherungsdatum</span><b>${esc(stamp)}</b></div><div><span>App-Version</span><b>${esc(uiState.pendingRestoreResult.meta.appVersion)}</b></div><div><span>Kalendertage</span><b>${uiState.pendingRestoreResult.meta.days}</b></div><div><span>Buchungen</span><b>${uiState.pendingRestoreResult.meta.entries}</b></div></div><p class="unified-help">Vor dem Überschreiben wird automatisch eine separate JSON-Sicherheitskopie des aktuellen Stands erzeugt.</p>`;openModal('restoreConfirmModal');
  }catch(e){alert(`Sicherung konnte nicht wiederhergestellt werden: ${e.message||'ungültige Datei'}`);$('restoreFile').value=''}};reader.onerror=()=>{alert('Die Datei konnte nicht gelesen werden.');$('restoreFile').value=''};reader.readAsText(file);
}
function cancelRestore(){uiState.pendingRestoreResult=null;if($('restoreFile'))$('restoreFile').value='';closeModal('restoreConfirmModal')}
function proceedRestore(){
  if(!uiState.pendingRestoreResult)return;const previous=state;let persisted=false;try{const safety=createBackupFile();downloadBlob(safety.name.replace('.json','_vor_Wiederherstellung.json'),safety);state=migrateState(clone(uiState.pendingRestoreResult.state));ensureHolidayYears();if(!saveState()){state=previous;calculationCache=null;calculationRevision++;throw new Error('Speichern fehlgeschlagen; bisheriger Stand bleibt aktiv')}persisted=true;uiState.pendingRestoreResult=null;closeModal('restoreConfirmModal');refreshAllDerivedViews();showToast('Sicherung wiederhergestellt');setTimeout(()=>location.reload(),500)}catch(e){if(!persisted){state=previous;calculationCache=null;calculationRevision++}alert(`Sicherung konnte nicht wiederhergestellt werden: ${e.message||'ungültige Datei'}`)}finally{if($('restoreFile'))$('restoreFile').value=''}
}

function removeInlineModalConfirm(id){const modal=$(id),sheet=modal?.querySelector('.sheet');sheet?.classList.remove('inline-confirm-active');sheet?.querySelector('.inline-card-confirm')?.remove()}
function showInlineModalConfirm(id,title,message,confirmLabel,onConfirm){
  const modal=$(id),sheet=modal?.querySelector('.sheet');if(!sheet)return;removeInlineModalConfirm(id);sheet.classList.add('inline-confirm-active');const panel=document.createElement('div');panel.className='inline-card-confirm';panel.innerHTML=`<div class="unified-card-head"><span class="unified-card-head-spacer"></span><div class="unified-card-title-wrap"><h2>${esc(title)}</h2></div><span class="unified-card-head-spacer"></span></div><div class="unified-card-body"><div class="unified-confirm-state"><div class="unified-confirm-icon danger">!</div><p>${esc(message)}</p></div></div><div class="unified-card-footer"><button type="button" class="cancel" data-inline-cancel>Weiter bearbeiten</button><button type="button" class="danger-button" data-inline-confirm>${esc(confirmLabel)}</button></div>`;sheet.appendChild(panel);panel.querySelector('[data-inline-cancel]').addEventListener('click',()=>{removeInlineModalConfirm(id);modalFocusable(modal)[0]?.focus()});panel.querySelector('[data-inline-confirm]').addEventListener('click',()=>{removeInlineModalConfirm(id);onConfirm?.()});panel.querySelector('[data-inline-cancel]').focus();
}
function modalSnapshot(id){
  const modal=$(id);if(!modal)return'';if(id==='dayModal')return JSON.stringify({draft:cleanDayCardDraft(uiState.dayCardDraft),view:uiState.dayCardCurrent?.view,form:dayCardFormSnapshot()});if(id==='settingsModal')return settingsCardFormSnapshot();
  const values=[...modal.querySelectorAll('input,select,textarea')].map(element=>({id:element.id||element.name||element.type,type:element.type,value:element.type==='checkbox'?element.checked:element.value}));return JSON.stringify(values);
}
function isModalDirty(id){if(id==='dayModal')return dayCardIsDirty()||dayCardSubviewDirty();if(id==='settingsModal')return settingsCardDirty();return guardedModalIds.has(id)&&modalBaselines.has(id)&&modalBaselines.get(id)!==modalSnapshot(id)}
function openModal(id){
  const modal=$(id);if(!modal)return;document.querySelectorAll('.modal.open').forEach(other=>{if(other!==modal){other.classList.remove('open');removeInlineModalConfirm(other.id);modalBaselines.delete(other.id)}});if(!modal.classList.contains('open'))modalFocusOrigins.set(id,document.activeElement);modal.classList.add('open');document.body.classList.add('modal-open');modalBaselines.set(id,modalSnapshot(id));updateDayQuickButton();setTimeout(()=>{const target=modal.querySelector('.unified-card-back:not([hidden]),.close-btn,button,input,select,textarea');target?.focus()},50);
}
function closeModal(id){
  const modal=$(id);if(!modal)return;removeInlineModalConfirm(id);modal.classList.remove('open');modalBaselines.delete(id);const origin=modalFocusOrigins.get(id);modalFocusOrigins.delete(id);if(!document.querySelector('.modal.open'))document.body.classList.remove('modal-open');updateDayQuickButton();if(origin&&document.contains(origin))origin.focus({preventScroll:true});
}
function runAfterDirtyCheck(id,action){if(isModalDirty(id)){showInlineModalConfirm(id,'Änderungen verwerfen?','Die noch nicht gespeicherten Eingaben gehen verloren.','Verwerfen',()=>{closeModal(id);action?.()});return}closeModal(id);action?.()}
function requestCloseModal(id){
  if(id==='carryModal91'){rollover91.promptedYear=Number(todayKey().slice(0,4));rollover91.context=null;closeModal(id);return}
  if(id==='dayModal'){requestDayCardClose();return}if(id==='settingsModal'){requestSettingsCardClose();return}if(id==='restoreConfirmModal'){cancelRestore();return}
  if(isModalDirty(id)){showInlineModalConfirm(id,'Änderungen verwerfen?','Die noch nicht gespeicherten Eingaben gehen verloren.','Verwerfen',()=>closeModal(id));return}closeModal(id);
}
function deleteAbsenceForDay(k,scope='day'){
  const d=state.days[k];if(!d?.absence)return;const dates=scope==='group'&&d.absenceGroupId?absenceGroupDays(d.absenceGroupId).map(x=>x.date):[k],what=dates.length>1?`den gesamten Abwesenheitszeitraum mit ${dates.length} Arbeitstagen`:'die Abwesenheit dieses Tages';
  showInlineModalConfirm('absenceModal','Abwesenheit löschen?',`${what} löschen? Vorhandene Arbeitszeitbuchungen bleiben erhalten.`,'Löschen',()=>{const nowIso=new Date().toISOString();dates.forEach(date=>{const day=state.days[date];if(!day)return;clearAbsenceFields(day);day.edited=true;day.modifiedAt=nowIso;if(IMPORTED_BY_DATE[date])day.importCleared=true;state.days[date]=day});state.settings.lastEditedDay=k;saveState();closeModal('absenceModal');refreshAllDerivedViews();showToast(dates.length>1?'Abwesenheitszeitraum gelöscht':'Abwesenheit gelöscht')});
}

function bindExtendedUiEvents(){
  $('dayCardBack')?.addEventListener('click',()=>dayCardBack());$('dayCardClose').addEventListener('click',requestDayCardClose);$('settingsCardBack').addEventListener('click',requestSettingsCardClose);$('settingsCardClose').addEventListener('click',requestSettingsCardClose);$('openTargetRuleBtn').addEventListener('click',()=>openSettingsCard('target'));$('openStartBalanceBtn').addEventListener('click',()=>openSettingsCard('balance'));$('openHolidayRegionBtn').addEventListener('click',()=>openSettingsCard('holidays'));$('openOfflineInfoBtn').addEventListener('click',()=>openSettingsCard('offline'));$('restoreConfirmClose').addEventListener('click',cancelRestore);$('restoreCancelBtn').addEventListener('click',cancelRestore);$('restoreProceedBtn').addEventListener('click',proceedRestore);renderSettings();
}

/* Auch verbleibende direkte Lösch-/Konfliktaktionen bestätigen innerhalb derselben Karte */
function deleteSingleEntry(){
  if(uiState.singleEntryDate===null||uiState.singleEntryIndex<0)return;
  const date=uiState.singleEntryDate,index=uiState.singleEntryIndex,d=clone(dayObject(date,true)),entry=(d.entries||[])[index];if(!entry)return;
  const label=entry.type==='in'?'Kommen':'Gehen',time=entry.logged||entry.actual||'';
  showInlineModalConfirm('entryModal','Buchung löschen?',`${label}${time?` um ${time}`:''} wirklich löschen? Die Aktion kann unmittelbar rückgängig gemacht werden.`,'Löschen',()=>{
    d.entries.splice(index,1);d.edited=true;d.importCleared=!!IMPORTED_BY_DATE[date];d.modifiedAt=new Date().toISOString();state.days[date]=d;touchDay(date);closeModal('entryModal');refreshAllDerivedViews();showUndoToast(`${label} ${time} gelöscht.`,()=>restoreDeletedEntry(date,index,entry));
  });
}
function commitAbsencePlan(plan){
  const policy=$('absenceConflictPolicy').value,context=uiState.absenceEditorContext||{mode:'new'},oldGroup=context.originalGroupId,groupId=context.scope==='group'&&oldGroup?oldGroup:newAbsenceGroupId(),code=$('absenceType').value,label=absenceLabel(code),extent=$('absenceExtent').value,note=$('absenceNote').value.trim(),nowIso=new Date().toISOString();
  const selected=policy==='skip'?plan.workdays.filter(k=>!plan.conflicts.includes(k)):plan.workdays;if(!selected.length){alert('Alle berücksichtigten Tage wurden wegen vorhandener Konflikte übersprungen.');return}
  if(context.mode==='edit'){
    const oldDates=context.scope==='group'&&oldGroup?absenceGroupDays(oldGroup).map(d=>d.date):[context.sourceDate];oldDates.forEach(k=>{const d=state.days[k];if(d){clearAbsenceFields(d);d.edited=true;d.modifiedAt=nowIso;state.days[k]=d}});
  }
  selected.forEach(k=>{const d=clone(dayObject(k,true));if(policy==='replace'&&plan.conflicts.includes(k)){d.entries=[];d.pauseMinutes=0;if(IMPORTED_BY_DATE[k])d.importCleared=true;clearAbsenceFields(d)}d.absence=label;d.absenceCode=code;d.absenceDuration=extent;delete d.absenceMinutes;d.absenceNote=note;d.absenceGroupId=groupId;d.absenceCreatedAt=d.absenceCreatedAt||nowIso;d.absenceUpdatedAt=nowIso;d.edited=true;d.modifiedAt=nowIso;d.archived=Number(k.slice(0,4))<new Date().getFullYear();state.days[k]=d});
  state.settings.lastEditedDay=selected[0];state.settings.lastActivityAt=nowIso;saveState();uiState.cursorDate=parseDateKey(selected[0]);closeModal('absenceModal');refreshAllDerivedViews();showToast(`${label} für ${selected.length} Arbeitstag(e) gespeichert`);
}
function saveAbsence(){
  const plan=absencePlan();if(plan.error){alert(plan.error);return}if(!plan.workdays.length){alert('Im ausgewählten Zeitraum liegt kein berücksichtigter Arbeitstag. Wochenenden und Feiertage werden ausgelassen.');return}
  const policy=$('absenceConflictPolicy').value;if(plan.conflicts.length&&policy==='abort'){alert('Es bestehen Konflikte mit vorhandenen Buchungen oder einer anderen Abwesenheit. Wähle „überspringen“ oder „ersetzen“, oder passe den Zeitraum an.');return}
  if(plan.conflicts.length&&policy==='replace'){
    showInlineModalConfirm('absenceModal','Vorhandene Einträge ersetzen?',`${plan.conflicts.length} betroffene Tag(e) enthalten Buchungen oder Abwesenheiten. Diese Einträge werden durch die neue Abwesenheit ersetzt.`,'Ersetzen',()=>commitAbsencePlan(plan));return;
  }
  commitAbsencePlan(plan);
}


/* Eindeutige Tagesbearbeitung, verbindliche Rundung und ruhige Heute-Seite */
function renderToday(){
  ensureHolidayYear(new Date().getFullYear());
  const d=dayObject(todayKey());
  document.title=`Arbeitszeit PWA · Version ${APP_VERSION}`;
  updateClock();
  const banner=$('todayAbsenceBanner'),full=hasFullAbsence(d),half=d.absence&&absenceDuration(d)==='half';
  banner.hidden=!d.absence;document.querySelector('.punch-grid')?.classList.toggle('absence-full',full);
  if(d.absence){
    $('todayAbsenceTitle').textContent=half?`Heute: ${d.absence} (halber Tag)`:`Heute ist ${d.absence} eingetragen`;
    $('todayAbsenceText').textContent=half?`Die Sollzeit ist auf ${formatDuration(targetMinutesForDate(d.date,d),{signed:false})} Stunden reduziert; Arbeitszeitbuchungen bleiben möglich.`:`Die Sollzeit beträgt heute ${formatDuration(targetMinutesForDate(d.date,d),{signed:false})} Stunden.`;
  }
  renderWorkdayIssueIndicators();renderTodayCapture(d);updateCountdown();
}


function openQuickAdd(date=todayKey()){
  uiState.quickContextDate=date||todayKey();
  openModal('quickAddModal');
}
function openFullDayForDate(date=uiState.quickContextDate,sourceModalId=null){
  const target=isDateKey(date)?date:todayKey();
  ['quickAddModal','entryModal'].forEach(id=>{if($(id)?.classList.contains('open'))closeModal(id)});
  openDayEditor(target);
}

function updateAbsenceSummary(){
  const box=$('absenceSummary'),from=$('absenceFrom').value,to=$('absenceTo').value,halfOption=$('absenceExtent').querySelector('option[value="half"]'),multi=!!(from&&to&&from!==to);
  halfOption.disabled=multi;if(multi&&$('absenceExtent').value==='half')$('absenceExtent').value='full';
  const plan=absencePlan(),policyField=$('absenceConflictPolicyField');syncAbsenceExistingNotice();
  box.classList.toggle('has-conflict',!!plan.conflicts?.length);
  if(plan.error){
    policyField.hidden=true;box.innerHTML=`<div class="absence-preview-error"><b>Eingaben prüfen</b><span>${esc(plan.error)}</span></div>`;$('saveAbsenceBtn').disabled=true;return;
  }
  const weekendCount=plan.range.filter(k=>{const day=parseDateKey(k).getDay();return day===0||day===6}).length;
  const holidayCount=Math.max(0,plan.range.length-plan.workdays.length-weekendCount);
  policyField.hidden=!plan.conflicts.length;if(!plan.conflicts.length)$('absenceConflictPolicy').value='abort';
  const workText=`${plan.workdays.length} ${plan.workdays.length===1?'Arbeitstag wird':'Arbeitstage werden'} berücksichtigt.`;
  const skipped=[];
  if(holidayCount)skipped.push(`${holidayCount} ${holidayCount===1?'Feiertag wird':'Feiertage werden'} ausgelassen`);
  if(weekendCount)skipped.push(`${weekendCount} ${weekendCount===1?'Wochenendtag wird':'Wochenendtage werden'} ausgelassen`);
  const neutral=`<p>${workText}${skipped.length?` ${skipped.join(' und ')}.`:''}</p>`;
  const conflict=plan.conflicts.length?`<div class="conflict">Konflikte an ${plan.conflicts.length} Tag(en): ${plan.conflicts.slice(0,4).map(k=>formatDate(k,{day:'2-digit',month:'2-digit'})).join(', ')}${plan.conflicts.length>4?' …':''}. Es wird nichts still überschrieben.</div>`:'';
  box.innerHTML=neutral+conflict;$('saveAbsenceBtn').disabled=!plan.workdays.length;
}






function loadDayEditorDate(k){
  uiState.dayCockpit={inlineIndex:null,panel:null};
  const key=isDateKey(k)&&k>=TRACKING_START_DATE?k:todayKey(),d=clone(dayObject(key));
  uiState.dayCardOriginal=d;uiState.dayCardDraft=clone(d);uiState.dayCardCurrent={view:'overview',params:{}};uiState.dayCardStack=[];uiState.dayCardConfirmState=null;uiState.dayCardRestoreForm=null;$('editDate').value=key;renderDayCard();
}
function requestDayEditorDateChange(k){
  if(!isDateKey(k)||k<TRACKING_START_DATE){renderDayCard();return}
  if(k===$('editDate').value)return;
  if(dayCardIsDirty()||dayCockpitPendingDirty()){
    dayCardAskConfirm({title:'Tag wechseln?',message:'Nicht gespeicherte Änderungen des aktuellen Tages gehen verloren.',confirmLabel:'Tag wechseln',cancelLabel:'Weiter bearbeiten',onConfirm:()=>loadDayEditorDate(k)});return;
  }
  loadDayEditorDate(k);
}

function settingsCardFormSnapshot(){
  if(uiState.settingsCardView==='sound')return JSON.stringify({enabled:!!$('soundDraftEnabled')?.checked,profile:$('soundDraftProfile')?.value||'standard'});
  if(uiState.settingsCardView==='target')return JSON.stringify({hours:$('settingsTargetHours')?.value||'',from:$('settingsTargetFrom')?.value||''});
  if(uiState.settingsCardView==='holidays')return JSON.stringify({region:$('settingsRegionValue')?.value||'',from:$('settingsRegionFrom')?.value||'',christmas:!!$('settingsChristmasEve')?.checked,newyear:!!$('settingsNewYearsEve')?.checked});
  if(uiState.settingsCardView==='region')return JSON.stringify({region:$('settingsRegionValue')?.value||'',from:$('settingsRegionFrom')?.value||''});
  if(uiState.settingsCardView==='balance')return JSON.stringify({balance:$('settingsStartBalance')?.value||''});return'';
}
function renderSettingsHolidays(){
  const current=effectiveRegionRuleToday(),options=Object.entries(HOLIDAY_REGIONS).map(([key,label])=>`<option value="${key}" ${key===current.region?'selected':''}>${esc(label)}</option>`).join('');
  $('settingsModalTitle').textContent='Feiertage';$('settingsModalContext').textContent=`Aktuell ${HOLIDAY_REGIONS[current.region]} seit ${formatDate(current.from,{day:'2-digit',month:'2-digit',year:'numeric'})}`;
  $('settingsCardBody').innerHTML=`<div class="unified-form"><div class="field"><label for="settingsRegionValue">Bundesland</label><select id="settingsRegionValue">${options}</select></div><div class="field"><label for="settingsRegionFrom">Gültig ab</label><div class="native-input-shell"><input id="settingsRegionFrom" type="date" min="${TRACKING_START_DATE}" value="${todayKey()}"></div></div><div class="settings-holiday-switches"><label class="settings-inline-switch" for="settingsChristmasEve"><span><b>Heiligabend betrieblich frei</b><small>Sollzeit 0 Stunden</small></span><span class="switch"><input id="settingsChristmasEve" type="checkbox" ${state.settings.freeChristmasEve!==false?'checked':''}><span></span></span></label><label class="settings-inline-switch" for="settingsNewYearsEve"><span><b>Silvester betrieblich frei</b><small>Sollzeit 0 Stunden</small></span><span class="switch"><input id="settingsNewYearsEve" type="checkbox" ${state.settings.freeNewYearsEve!==false?'checked':''}><span></span></span></label></div><div id="settingsCardError" class="unified-inline-error" hidden role="alert"></div><div class="unified-rule-note"><b>Feiertagsberechnung</b><p>Gesetzliche Feiertage werden offline aus dem gültigen Bundesland abgeleitet. Betriebliche Feiertage haben unabhängig davon eine Sollzeit von 0 Stunden.</p></div></div>`;
  settingsCardFooter('<button type="button" class="cancel" id="settingsHolidayCancel">Abbrechen</button><button type="button" class="save" id="settingsHolidayApply">Übernehmen</button>');
  $('settingsHolidayCancel').addEventListener('click',requestSettingsCardClose);$('settingsHolidayApply').addEventListener('click',applyHolidaySettings);uiState.settingsCardBaseline=settingsCardFormSnapshot();
}
function renderSettingsSound(){
  $('settingsModalTitle').textContent='Buchungsquittierton';$('settingsModalContext').textContent='Kommen und Gehen';
  const p=normalizeBookingToneProfile(state.settings.bookingToneProfile),enabled=state.settings.bookingSoundEnabled===true;
  $('settingsCardBody').innerHTML='<div class="unified-form"><label class="settings-inline-switch" for="soundDraftEnabled"><span>Buchungston aktivieren</span><span class="switch"><input id="soundDraftEnabled" type="checkbox" '+(enabled?'checked':'')+'><span></span></span></label><div class="field"><label for="soundDraftProfile">Klangprofil</label><select id="soundDraftProfile">'+['standard','wood','warm'].map(k=>'<option value="'+k+'" '+(k===p?'selected':'')+'>'+bookingToneLabel(k)+'</option>').join('')+'</select><small id="soundProfileHint"></small></div><div class="field"><label>Testton abspielen</label><div class="sound-test-buttons"><button type="button" class="dialog-action dialog-action-secondary" id="soundTestIn">Kommen</button><button type="button" class="dialog-action dialog-action-secondary" id="soundTestOut">Gehen</button></div><p id="soundTestStatus" role="status" aria-live="polite"></p></div><div class="unified-rule-note"><b>Hinweis</b><p>Probehören ohne Arbeitszeitbuchung. Die tatsächliche Hörbarkeit hängt von der Medienausgabe und Lautstärke des iPhone ab.</p></div></div>';
  settingsCardFooter('<button type="button" class="cancel" id="settingsSoundCancel">Abbrechen</button><button type="button" class="save" id="settingsSoundApply">Übernehmen</button>');
  const refresh=()=>{stopBookingSound();setBookingSoundStatus('');$('soundProfileHint').textContent={standard:'Bisheriger Quittierungston',wood:'Dezent, trocken und organisch',warm:'Warm, harmonisch und melodisch'}[normalizeBookingToneProfile($('soundDraftProfile').value)];renderBookingSoundControls()};
  $('soundDraftEnabled').addEventListener('change',refresh);$('soundDraftProfile').addEventListener('change',refresh);
  $('soundTestIn').addEventListener('click',()=>testBookingSound('in'));$('soundTestOut').addEventListener('click',()=>testBookingSound('out'));
  $('settingsSoundCancel').addEventListener('click',requestSettingsCardClose);
  $('settingsSoundApply').addEventListener('click',()=>{const oldEnabled=state.settings.bookingSoundEnabled,oldProfile=state.settings.bookingToneProfile;state.settings.bookingSoundEnabled=$('soundDraftEnabled').checked;state.settings.bookingToneProfile=normalizeBookingToneProfile($('soundDraftProfile').value);if(!saveState()){state.settings.bookingSoundEnabled=oldEnabled;state.settings.bookingToneProfile=oldProfile;return}stopBookingSound();closeModal('settingsModal');renderSettings();showToast('Buchungston gespeichert')});
  refresh();uiState.settingsCardBaseline=settingsCardFormSnapshot();
}
function renderSettingsCard(){
  $('settingsCardBack').hidden=true;$('settingsModalContext').textContent='';
  if(uiState.settingsCardView==='target')renderSettingsTarget();else if(uiState.settingsCardView==='holidays')renderSettingsHolidays();else if(uiState.settingsCardView==='region')renderSettingsRegion();else if(uiState.settingsCardView==='balance')renderSettingsBalance();else if(uiState.settingsCardView==='sound')renderSettingsSound();else if(uiState.settingsCardView==='offline')renderSettingsOffline();else if(uiState.settingsCardView==='confirm')renderSettingsConfirm();
  if(uiState.settingsCardRestoreForm){const data=uiState.settingsCardRestoreForm;uiState.settingsCardRestoreForm=null;requestAnimationFrame(()=>{if($('settingsTargetHours'))$('settingsTargetHours').value=data.hours;if($('settingsTargetFrom'))$('settingsTargetFrom').value=data.from;if($('settingsRegionValue'))$('settingsRegionValue').value=data.region;if($('settingsRegionFrom'))$('settingsRegionFrom').value=data.from;if($('settingsChristmasEve'))$('settingsChristmasEve').checked=!!data.christmas;if($('settingsNewYearsEve'))$('settingsNewYearsEve').checked=!!data.newyear;if($('settingsStartBalance'))$('settingsStartBalance').value=data.balance;if($('soundDraftEnabled')){$('soundDraftEnabled').checked=!!data.enabled;$('soundDraftProfile').value=normalizeBookingToneProfile(data.profile);$('soundDraftProfile').dispatchEvent(new Event('change'))}uiState.settingsCardBaseline=settingsCardFormSnapshot()})}
}
function requestSettingsCardClose(){
  if(uiState.settingsCardView==='sound')stopBookingSound();
  if(uiState.settingsCardView==='confirm'){const current=uiState.settingsCardConfirmState;uiState.settingsCardView=current.returnView;uiState.settingsCardRestoreForm=current.form;uiState.settingsCardConfirmState=null;renderSettingsCard();return}
  if(settingsCardDirty()){
    const view=uiState.settingsCardView,form=view==='sound'?{enabled:$('soundDraftEnabled').checked,profile:$('soundDraftProfile').value}:view==='target'?{hours:$('settingsTargetHours').value,from:$('settingsTargetFrom').value}:view==='holidays'?{region:$('settingsRegionValue').value,from:$('settingsRegionFrom').value,christmas:$('settingsChristmasEve').checked,newyear:$('settingsNewYearsEve').checked}:view==='region'?{region:$('settingsRegionValue').value,from:$('settingsRegionFrom').value}:{balance:$('settingsStartBalance').value};
    settingsAskConfirm({title:'Eingaben verwerfen?',message:'Die noch nicht übernommenen Änderungen gehen verloren.',confirmLabel:'Verwerfen',danger:true,returnView:view,form,onConfirm:()=>closeModal('settingsModal')});return;
  }
  closeModal('settingsModal');
}
function commitHolidaySettings(from,region,christmas,newyear,regionChanged){
  if(regionChanged)state.settings.holidayRegionRules=upsertEffectiveRule(normalizeHolidayRegionRules(state.settings.holidayRegionRules),{from,region});
  state.settings.freeChristmasEve=christmas;state.settings.freeNewYearsEve=newyear;state.settings.holidayRegion=holidayRegionFromSettings(todayKey(),state.settings);
  ensureHolidayYears(Number(from.slice(0,4)),new Date().getFullYear()+1);saveState();refreshAllDerivedViews();renderSettings();closeModal('settingsModal');showToast('Feiertagseinstellungen gespeichert');
}
function applyHolidaySettings(){
  const from=$('settingsRegionFrom').value,region=$('settingsRegionValue').value,christmas=$('settingsChristmasEve').checked,newyear=$('settingsNewYearsEve').checked,error=$('settingsCardError');
  if(!isDateKey(from)||from<TRACKING_START_DATE||!HOLIDAY_REGIONS[region]){error.hidden=false;error.textContent='Bundesland und Gültigkeitsdatum prüfen.';return}
  if(from===TRACKING_START_DATE&&region!=='HE'){error.hidden=false;error.textContent='Der verbindliche Ausgangswert ab 01.11.2022 bleibt Hessen. Wähle für einen späteren Wechsel ein späteres Gültigkeitsdatum.';return}
  const effective=holidayRegionFromSettings(from,state.settings),regionChanged=effective!==region||normalizeHolidayRegionRules(state.settings.holidayRegionRules).some(r=>r.from===from&&r.region!==region);
  const form={region,from,christmas,newyear};
  if(regionChanged&&from<=todayKey()){
    settingsAskConfirm({title:'Rückwirkendes Bundesland bestätigen',message:`Bundesland ab ${formatDate(from,{day:'2-digit',month:'2-digit',year:'numeric'})} auf ${HOLIDAY_REGIONS[region]} ändern? Gesetzliche Feiertage und Zeitkonto werden erst ab diesem Datum neu berechnet.`,confirmLabel:'Feiertage übernehmen',returnView:'holidays',form,onConfirm:()=>commitHolidaySettings(from,region,christmas,newyear,true)});return;
  }
  commitHolidaySettings(from,region,christmas,newyear,regionChanged);
}
function renderSettings(){
  $('employeeName').value=state.settings.employeeName||'';if($('checkpointBalance'))$('checkpointBalance').value=formatDuration(state.settings.startBalanceMinutes||0);if($('startBalanceCurrentValue'))$('startBalanceCurrentValue').textContent=formatDuration(state.settings.startBalanceMinutes||0);
  $('freeChristmasEve').checked=state.settings.freeChristmasEve!==false;$('freeNewYearsEve').checked=state.settings.freeNewYearsEve!==false;$('todayWidgetEnabled').checked=state.settings.todayWidgetEnabled!==false;$('bookingSoundCurrentValue').textContent=state.settings.bookingSoundEnabled?bookingToneLabel(state.settings.bookingToneProfile):'Aus';$('reportSignature').checked=state.settings.reportSignature!==false;
  const target=effectiveTargetRuleToday(),region=effectiveRegionRuleToday(),y=new Date().getFullYear(),ent=vacationEntitlementForYear(y);
  $('targetCurrentValue').textContent=`${formatDuration(target.minutes,{signed:false})} h`;$('targetCurrentSince').textContent=`Gültig seit ${formatDate(target.from,{day:'2-digit',month:'2-digit',year:'numeric'})}`;
  $('holidayRegionCurrentValue').textContent=HOLIDAY_REGIONS[region.region];$('holidayRegionCurrentSince').textContent=`Gültig seit ${formatDate(region.from,{day:'2-digit',month:'2-digit',year:'numeric'})}`;
  if($('holidaySettingsSummary'))$('holidaySettingsSummary').textContent=`${HOLIDAY_REGIONS[region.region]} · gesetzliche und betriebliche Feiertage`;
  if($('vacationSettingsTitle'))$('vacationSettingsTitle').textContent='Urlaubsanspruch';if($('vacationSettingsSummary'))$('vacationSettingsSummary').textContent='Anspruch und Übertrag je Kalenderjahr';if($('vacationEntitlementCurrentValue'))$('vacationEntitlementCurrentValue').textContent=formatVacationDays(ent.days+ent.carryover);
  $('lastExternalBackup').textContent=formatExternalBackup(state.settings.lastExternalBackupAt);$('appVersion').textContent=`Version ${APP_VERSION}`;renderBookingSoundControls();
}


/* Konsolidiertes Tagescockpit, Zukunftsstatus und UI-Bereinigung */
function dayCockpitDateLabel(key){return formatDate(key,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}
function dayCockpitStatus(key,draft,validation){
  if(draft.workdayIssueReview?.label)return'✓ Geprüft – Minusstunden korrekt';
  if(!validation.valid)return'! Buchungsfolge prüfen';
  const status=dayStatus({...draft,date:key});
  return status==='Vollständig'||status==='Halbe Abwesenheit + Arbeitszeit'?'✓ Vollständig':status;
}
function dayCockpitFutureLabel(key,d){
  const weekday=parseDateKey(key).getDay(),code=dayAbsenceCode(d);
  if(d.holiday)return d.holiday;
  if(weekday===0||weekday===6)return'Wochenende';
  if(code==='vacation')return absenceDuration(d)==='half'?'½ Tag Urlaub geplant':'Urlaub geplant';
  if(code==='timeOff')return'Zeitausgleich geplant';
  if(code==='sick')return'Krankheit eingetragen';
  if(d.absence)return`${d.absence} eingetragen`;
  return'Noch nicht verfügbar';
}
function dayCockpitMenuHtml(){
  const key=$('editDate').value,d=uiState.dayCardDraft||{},hasBookings=(d.entries||[]).length||Number(d.pauseMinutes),hasImport=!!IMPORTED_BY_DATE[key],reviewed=!!d.workdayIssueReview,issue=workdayIssueForDate(key,{includeReviewed:true});
  return `<button role="menuitem" data-day-menu="report">Tagesbericht und PDF</button>${hasBookings?'<button role="menuitem" data-day-menu="clear" class="danger">Buchungen und Pause löschen</button>':''}${hasImport?'<button role="menuitem" data-day-menu="restore">Ursprüngliche Importdaten wiederherstellen</button>':''}${reviewed?'<button role="menuitem" data-day-menu="unreview">Prüfstatus zurücknehmen</button>':issue?'<button role="menuitem" data-day-menu="review">Prüfstatus setzen</button>':''}`;
}
function closeDayCockpitMenu(){const pop=$('dayMenuPopover'),btn=$('dayMenuButton');if(pop)pop.hidden=true;if(btn)btn.setAttribute('aria-expanded','false')}
function renderDayCockpitMenu(){const pop=$('dayMenuPopover');if(!pop)return;pop.innerHTML=dayCockpitMenuHtml();pop.querySelectorAll('[data-day-menu]').forEach(button=>button.addEventListener('click',()=>handleDayCockpitMenu(button.dataset.dayMenu)))}
function handleDayCockpitMenu(action){
  closeDayCockpitMenu();const key=$('editDate').value;
  if(action==='report'){if(dayCardIsDirty()||dayCockpitPendingDirty()){showToast('Bitte den Tag zuerst speichern oder die Änderungen verwerfen.');return}if(key>todayKey()){showToast('Tagesberichte sind nur bis heute möglich.');return}closeModal('dayModal');directPdf87(buildDayReportModel(key));return}
  if(action==='clear'){dayCardAskConfirm({title:'Buchungen und Pause löschen?',message:'Abwesenheit und Kommentar bleiben erhalten. Die Änderung wird erst mit „Tag speichern“ dauerhaft.',confirmLabel:'Löschen',onConfirm:()=>{uiState.dayCardDraft.entries=[];uiState.dayCardDraft.pauseMinutes=0;if(IMPORTED_BY_DATE[key])uiState.dayCardDraft.importCleared=true;uiState.dayCockpit.inlineIndex=null;renderDayCard()}});return}
  if(action==='restore'){dayCardAskConfirm({title:'Importdaten wiederherstellen?',message:'Vorgemerkte lokale Änderungen dieses Tages werden durch die ursprünglichen Importdaten ersetzt.',confirmLabel:'Wiederherstellen',danger:false,onConfirm:()=>{uiState.dayCardDraft=clone(IMPORTED_BY_DATE[key]);uiState.dayCardOriginal=clone(dayObject(key));uiState.dayCockpit={inlineIndex:null,panel:null};renderDayCard()}});return}
  if(action==='unreview'){delete uiState.dayCardDraft.workdayIssueReview;renderDayCard();return}
  if(action==='review'){const issue=workdayIssueForDate(key,{includeReviewed:true});if(issue)uiState.dayCardDraft.workdayIssueReview={signature:issue.signature,reviewedAt:new Date().toISOString(),label:'Geprüft – Minusstunden sind korrekt'};renderDayCard()}
}
function dayCockpitInlineEditor(index){
  const adding=index===-1,entries=uiState.dayCardDraft.entries||[],next=nextBookingActionMeta(entries),entry=adding?{type:next.type,actual:'',logged:'',source:'manual',edited:true}:clone(entries[index]);
  if(!entry)return'';
  return `<div class="day-inline-editor" data-inline-editor="${index}"><div class="day-inline-grid"><div class="field day-inline-type-field"><label for="dayInlineType">Art</label><select id="dayInlineType" data-base="${entry.type}"><option value="in" ${entry.type==='in'?'selected':''}>Kommen</option><option value="out" ${entry.type==='out'?'selected':''}>Gehen</option></select></div><div class="field day-inline-time-field"><label for="dayInlineActual">Tatsächlich</label><div class="native-input-shell day-inline-time-shell"><input id="dayInlineActual" type="time" value="${esc(entry.actual||'')}"></div></div><div class="field day-inline-time-field"><label for="dayInlineLogged">Dokumentiert</label><div class="native-input-shell day-inline-time-shell"><input id="dayInlineLogged" type="time" value="${esc(entry.logged||'')}"></div></div></div><div class="day-inline-error" id="dayInlineError" hidden></div><div class="day-inline-actions">${adding?'':'<button type="button" class="danger-link" id="dayInlineDelete">Buchung löschen</button>'}<div class="day-inline-action-buttons"><button type="button" id="dayInlineCancel">Abbrechen</button><button type="button" class="primary" id="dayInlineSave">Übernehmen</button></div></div></div>`;
}
function dayCockpitPanel(key,future){
  const panel=uiState.dayCockpit.panel,d=uiState.dayCardDraft;if(!panel)return'';
  if(panel==='pause')return `<div class="day-detail-panel"><h4>Pause</h4>${future?'<p>Zukünftige Pausen sind gesperrt.</p>':`<div class="pause-stepper"><button type="button" id="dayPauseMinus" aria-label="Pause um fünf Minuten verringern">−</button><input id="dayPauseInline" inputmode="numeric" min="0" step="1" type="number" value="${Math.max(0,Number(d.pauseMinutes)||0)}"><button type="button" id="dayPausePlus" aria-label="Pause um fünf Minuten erhöhen">+</button></div><div class="pause-presets">${[15,30,45,60].map(v=>`<button type="button" data-pause-preset="${v}" class="${Number(d.pauseMinutes)===v?'active':''}">${v}</button>`).join('')}</div><div class="panel-actions"><button type="button" id="dayPanelCancel">Abbrechen</button><button type="button" class="primary" id="dayPauseApply">Übernehmen</button></div>`}</div>`;
  if(panel==='comment')return `<div class="day-detail-panel"><h4>Kommentar</h4><textarea id="dayCommentInline" rows="4" placeholder="Kommentar für diesen Tag">${esc(d.note||'')}</textarea><div class="panel-actions"><button type="button" id="dayPanelCancel">Abbrechen</button><button type="button" class="primary" id="dayCommentApply">Übernehmen</button></div></div>`;
  if(panel==='absence'){
    const code=dayAbsenceCode(d)||'none',holiday=code==='holiday'||!!d.holiday;
    if(holiday)return `<div class="day-detail-panel"><h4>Abwesenheit</h4><p><b>${esc(d.holiday||d.absence||'Feiertag')}</b></p><p>Feiertage werden aus der Feiertagslogik abgeleitet und hier nicht verändert.</p><div class="panel-actions"><button type="button" id="dayPanelCancel">Schließen</button></div></div>`;
    return `<div class="day-detail-panel"><h4>Abwesenheit</h4><div class="absence-inline-grid"><div class="field"><label for="dayAbsenceInlineType">Art</label><select id="dayAbsenceInlineType" data-base="${code}"><option value="none">Keine Abwesenheit</option><option value="vacation" ${code==='vacation'?'selected':''}>Urlaub</option><option value="sick" ${code==='sick'?'selected':''}>Krankheit</option><option value="timeOff" ${code==='timeOff'?'selected':''}>Zeitausgleich</option><option value="other" ${code==='other'?'selected':''}>Sonstige</option></select></div><div class="field"><label for="dayAbsenceInlineExtent">Umfang</label><select id="dayAbsenceInlineExtent" data-base="${absenceDuration(d)==='half'?'half':'full'}"><option value="full" ${absenceDuration(d)!=='half'?'selected':''}>Ganzer Tag</option><option value="half" ${absenceDuration(d)==='half'?'selected':''}>Halber Tag</option></select></div></div><div class="field"><label for="dayAbsenceInlineNote">Notiz</label><textarea id="dayAbsenceInlineNote" rows="2">${esc(d.absenceNote||'')}</textarea></div><div class="day-inline-error" id="dayAbsenceInlineError" hidden></div><div class="panel-actions"><button type="button" id="dayPanelCancel">Abbrechen</button><button type="button" class="primary" id="dayAbsenceApplyInline">Übernehmen</button></div></div>`;
  }
  return'';
}
function renderDayOverview(){
  const key=$('editDate').value,d=uiState.dayCardDraft,entries=d.entries||[],future=key>todayKey(),calc=calculateDay({...d,date:key}),validation=validateDayEditorEntries(entries,key),status=dayCockpitStatus(key,d,validation),fullAbsence=!!d.absence&&absenceDuration(d)==='full',conflict=fullAbsence&&entries.length;
  const rows=entries.map((entry,index)=>{const error=validation.errors[index]?.length,active=uiState.dayCockpit.inlineIndex===index;return `<div class="day-booking-row-wrap ${error?'has-error':''}"><button type="button" class="day-booking-row ${entry.type}" data-day-entry="${index}" ${future?'disabled':''}><span class="day-booking-kind"><i></i><b>${entry.type==='in'?'Kommen':'Gehen'}</b></span><span><small>Tatsächlich</small><strong>${esc(entry.actual||'–')}</strong></span><span><small>Dokumentiert</small><strong>${esc(entry.logged||'–')}</strong></span></button>${error?`<div class="booking-row-error">${esc(validation.errors[index].join(' '))}</div>`:''}${active?dayCockpitInlineEditor(index):''}</div>`}).join('');
  const futureHint=future?`<div class="day-future-hint"><b>${esc(dayCockpitFutureLabel(key,d))}</b><span>Buchungen und Pause bleiben gesperrt. Abwesenheiten und Kommentare können bearbeitet werden.</span></div>`:'';
  $('dayCardBody').innerHTML=`<div class="day-cockpit${uiState.dayCockpit.inlineIndex!==null?' booking-editor-open':''}"><div class="day-date-strip"><button type="button" id="dayDatePrevious" aria-label="Vorheriger Tag">‹</button><label class="day-date-picker" for="dayEditorDateSelector"><span>${esc(dayCockpitDateLabel(key))}</span><input id="dayEditorDateSelector" type="date" min="${TRACKING_START_DATE}" value="${key}"></label><button type="button" id="dayDateNext" aria-label="Nächster Tag">›</button></div><div class="day-status-grid"><div class="day-status-card day-status-state"><small>Status</small><b>${esc(status)}</b></div><div class="day-status-card"><small>Netto / Soll</small><b>${formatDuration(calc.net,{signed:false})} / ${formatDuration(calc.target,{signed:false})}</b></div><div class="day-status-card day-status-difference"><small>Differenz</small><b class="${future?'neutral':calc.diff<0?'red':calc.diff>0?'green':'neutral'}">${future?'–':formatDuration(calc.diff)}</b></div></div>${futureHint}${conflict?'<div class="day-conflict-banner">Ganztägige Abwesenheit und vorhandene Buchungen widersprechen sich. Die Buchungen bleiben sichtbar und müssen vor dem Speichern geprüft werden.</div>':''}<section class="day-bookings-section"><div class="day-section-head"><h3>BUCHUNGEN</h3><button type="button" id="dayBookingAdd" aria-label="Buchung hinzufügen" ${future?'disabled':''}>＋</button></div><div class="day-booking-list">${rows||`<div class="day-booking-empty">${fullAbsence?esc(dayCockpitFutureLabel(key,d).replace(' geplant','')):'Keine Buchungen vorhanden'}</div>`}${uiState.dayCockpit.inlineIndex===-1?dayCockpitInlineEditor(-1):''}</div></section><div class="day-detail-tabs"><button type="button" data-day-panel="pause" class="${uiState.dayCockpit.panel==='pause'?'active':''}" ${future?'disabled':''}><small>Pause</small><b>${Math.max(0,Number(d.pauseMinutes)||0)} Min.</b></button><button type="button" data-day-panel="absence" class="${uiState.dayCockpit.panel==='absence'?'active':''}"><small>Abwesenheit</small><b>${esc(d.absence?`${d.absence}${absenceDuration(d)==='half'?' · ½ Tag':''}`:'Keine')}</b></button><button type="button" data-day-panel="comment" class="${uiState.dayCockpit.panel==='comment'?'active':''}"><small>Kommentar</small><b>${normalizeNoteText(d.note)?'Vorhanden':'Keiner'}</b></button></div>${dayCockpitPanel(key,future)}</div>`;
  dayCardSetFooter('<button type="button" class="save single-footer-action" id="daySaveEdit">Tag speichern</button>');
  $('dayEditorDateSelector').addEventListener('change',event=>requestDayEditorDateChange(event.target.value));
  $('dayDatePrevious').addEventListener('click',()=>{const date=parseDateKey(key);date.setDate(date.getDate()-1);requestDayEditorDateChange(dateKey(date))});
  $('dayDateNext').addEventListener('click',()=>{const date=parseDateKey(key);date.setDate(date.getDate()+1);requestDayEditorDateChange(dateKey(date))});
  document.querySelectorAll('[data-day-entry]').forEach(button=>button.addEventListener('click',()=>requestDayCockpitUI({inlineIndex:Number(button.dataset.dayEntry),panel:null})));
  $('dayBookingAdd')?.addEventListener('click',()=>requestDayCockpitUI({inlineIndex:-1,panel:null}));
  document.querySelectorAll('[data-day-panel]').forEach(button=>button.addEventListener('click',()=>requestDayCockpitUI({inlineIndex:null,panel:uiState.dayCockpit.panel===button.dataset.dayPanel?null:button.dataset.dayPanel})));
  $('daySaveEdit').addEventListener('click',saveDayCard);
  bindDayCockpitInline();bindDayCockpitPanel();renderDayCockpitMenu();uiState.dayCardFormBaseline='';
}
function bindDayCockpitInline(){
  const box=document.querySelector('[data-inline-editor]');if(!box)return;const index=Number(box.dataset.inlineEditor),actual=$('dayInlineActual'),logged=$('dayInlineLogged'),type=$('dayInlineType');
  actual.addEventListener('input',()=>{logged.value=actual.value?roundLogged(actual.value,type.value):''});type.addEventListener('change',()=>{if(actual.value)logged.value=roundLogged(actual.value,type.value)});
  $('dayInlineCancel').addEventListener('click',()=>{uiState.dayCockpit.inlineIndex=null;renderDayCard()});
  $('dayInlineSave').addEventListener('click',()=>{const candidate={...(index>=0?uiState.dayCardDraft.entries[index]:{}),type:type.value,actual:actual.value,logged:logged.value,source:'manual',edited:true,editedAt:new Date().toISOString()},entries=clone(uiState.dayCardDraft.entries||[]);if(index>=0)entries[index]=candidate;else entries.push(candidate);const result=validateDayEditorEntries(entries,$('editDate').value);if(!result.valid){const err=index>=0?result.errors[index]:result.errors.at(-1);$('dayInlineError').hidden=false;$('dayInlineError').textContent=(err&&err.length?err.join(' '):'Die Buchungsfolge ist nicht plausibel.');return}uiState.dayCardDraft.entries=entries;uiState.dayCockpit.inlineIndex=null;renderDayCard()});
  $('dayInlineDelete')?.addEventListener('click',()=>dayCardAskConfirm({title:'Buchung löschen?',message:'Diese Buchung wird aus dem Tagesentwurf entfernt. Dauerhaft wird die Änderung erst mit „Tag speichern“.',confirmLabel:'Löschen',onConfirm:()=>{uiState.dayCardDraft.entries.splice(index,1);uiState.dayCockpit.inlineIndex=null;renderDayCard()}}));
}
function bindDayCockpitPanel(){
  $('dayPanelCancel')?.addEventListener('click',()=>{uiState.dayCockpit.panel=null;renderDayCard()});
  if($('dayPauseInline')){const input=$('dayPauseInline'),adjust=n=>input.value=String(Math.max(0,Math.round(Number(input.value)||0)+n));$('dayPauseMinus').addEventListener('click',()=>adjust(-5));$('dayPausePlus').addEventListener('click',()=>adjust(5));document.querySelectorAll('[data-pause-preset]').forEach(button=>button.addEventListener('click',()=>input.value=button.dataset.pausePreset));$('dayPauseApply').addEventListener('click',()=>{uiState.dayCardDraft.pauseMinutes=Math.max(0,Math.round(Number(input.value)||0));uiState.dayCockpit.panel=null;renderDayCard()})}
  $('dayCommentApply')?.addEventListener('click',()=>{uiState.dayCardDraft.note=$('dayCommentInline').value.trim();uiState.dayCockpit.panel=null;renderDayCard()});
  $('dayAbsenceApplyInline')?.addEventListener('click',()=>{const code=$('dayAbsenceInlineType').value,extent=$('dayAbsenceInlineExtent').value,note=$('dayAbsenceInlineNote').value.trim();if(code==='none')clearAbsenceFields(uiState.dayCardDraft);else{uiState.dayCardDraft.absence=absenceLabel(code);uiState.dayCardDraft.absenceCode=code;uiState.dayCardDraft.absenceDuration=extent;uiState.dayCardDraft.absenceNote=note;delete uiState.dayCardDraft.absenceMinutes;if(!uiState.dayCardDraft.absenceCreatedAt)uiState.dayCardDraft.absenceCreatedAt=new Date().toISOString();uiState.dayCardDraft.absenceUpdatedAt=new Date().toISOString()}uiState.dayCockpit.panel=null;renderDayCard()});
}
function dayCockpitPendingDirty(){
  const inline=document.querySelector('[data-inline-editor]');
  if(inline&&$('dayInlineType')){
    if($('dayInlineType').value!==$('dayInlineType').dataset.base||$('dayInlineActual').value!==$('dayInlineActual').defaultValue||$('dayInlineLogged').value!==$('dayInlineLogged').defaultValue)return true;
  }
  if($('dayPauseInline')&&Number($('dayPauseInline').value)!==Number($('dayPauseInline').defaultValue))return true;
  if($('dayCommentInline')&&$('dayCommentInline').value!==$('dayCommentInline').defaultValue)return true;
  if($('dayAbsenceInlineType')){
    if($('dayAbsenceInlineType').value!==$('dayAbsenceInlineType').dataset.base||$('dayAbsenceInlineExtent').value!==$('dayAbsenceInlineExtent').dataset.base||$('dayAbsenceInlineNote').value!==$('dayAbsenceInlineNote').defaultValue)return true;
  }
  return false;
}
function requestDayCockpitUI(next){
  const apply=()=>{uiState.dayCockpit={inlineIndex:next.inlineIndex??null,panel:next.panel??null};renderDayCard()};
  if(dayCockpitPendingDirty()){dayCardAskConfirm({title:'Eingaben verwerfen?',message:'Die noch nicht übernommenen Eingaben dieses Bereichs gehen verloren.',confirmLabel:'Verwerfen',cancelLabel:'Weiter bearbeiten',onConfirm:apply});return}
  apply();
}
function captureDayCardForm(){
  if($('dayInlineType'))return{kind:'inline',type:$('dayInlineType').value,actual:$('dayInlineActual').value,logged:$('dayInlineLogged').value};
  if($('dayPauseInline'))return{kind:'pause',pause:$('dayPauseInline').value};
  if($('dayCommentInline'))return{kind:'comment',note:$('dayCommentInline').value};
  if($('dayAbsenceInlineType'))return{kind:'absence',type:$('dayAbsenceInlineType').value,extent:$('dayAbsenceInlineExtent').value,note:$('dayAbsenceInlineNote').value};
  return captureDayCardLegacyForm();
}
function restoreDayCardForm(data){
  if(!data)return;
  if(!data.kind){restoreDayCardLegacyForm(data);return}
  requestAnimationFrame(()=>{
    if(data.kind==='inline'&&$('dayInlineType')){$('dayInlineType').value=data.type;$('dayInlineActual').value=data.actual;$('dayInlineLogged').value=data.logged}
    if(data.kind==='pause'&&$('dayPauseInline'))$('dayPauseInline').value=data.pause;
    if(data.kind==='comment'&&$('dayCommentInline'))$('dayCommentInline').value=data.note;
    if(data.kind==='absence'&&$('dayAbsenceInlineType')){$('dayAbsenceInlineType').value=data.type;$('dayAbsenceInlineExtent').value=data.extent;$('dayAbsenceInlineNote').value=data.note}
  });
}
function dayCardSubviewDirty(){return dayCockpitPendingDirty()}
function renderDayCard(){
  if(!$('dayModal')?.classList.contains('open')&&!uiState.dayCardDraft)return;const view=uiState.dayCardCurrent.view;$('dayModalTitle').textContent='Tag bearbeiten';$('dayModalContext').textContent='';$('dayCardBack')?.setAttribute('hidden','');$('dayMenuButton').hidden=view==='confirm';
  if(view==='confirm')renderDayConfirm();else{uiState.dayCardCurrent={view:'overview',params:{}};renderDayOverview();if(uiState.dayCardRestoreForm){const data=uiState.dayCardRestoreForm;uiState.dayCardRestoreForm=null;restoreDayCardForm(data)}}
}
function openDayEditor(k=todayKey()){const key=isDateKey(k)&&k>=TRACKING_START_DATE?k:todayKey();uiState.dayCockpit={inlineIndex:null,panel:null};$('editDate').value=key;openModal('dayModal');loadDayEditorDate(key)}
function saveDayCard(){
  if(!flushDayEditorInput())return;
  const key=$('editDate').value;if(!uiState.dayCardDraft||!key)return;const candidate=cleanDayCardDraft(uiState.dayCardDraft),validation=validateDayEditorEntries(candidate.entries||[],key);
  if(key>todayKey()){const original=cleanDayCardDraft(uiState.dayCardOriginal||{}),workChanged=JSON.stringify({entries:candidate.entries||[],pause:Number(candidate.pauseMinutes)||0})!==JSON.stringify({entries:original.entries||[],pause:Number(original.pauseMinutes)||0});if(workChanged){showToast('Zukünftige Buchungen und Pausen sind gesperrt.');loadDayEditorDate(key);return}}
  if(!validation.valid){showToast('Buchungsfolge prüfen');uiState.dayCockpit.inlineIndex=Math.max(0,validation.errors.findIndex(x=>x.length));renderDayCard();return}
  if(dayAbsenceCode(candidate)!=='holiday'&&candidate.absence&&absenceDuration(candidate)==='full'&&(candidate.entries||[]).length){showToast('Ganztägige Abwesenheit und Buchungen können nicht gemeinsam gespeichert werden');uiState.dayCockpit.panel='absence';renderDayCard();return}
  const calculated=calculateDay(candidate,key);if(validateEntries(candidate.entries).complete&&validateEntries(candidate.entries).plausible&&Number(candidate.pauseMinutes)>calculated.gross){showToast('Pause darf die Arbeitszeit nicht überschreiten');return}
  if(!dayCardIsDirty()){uiState.dayCardDraft=null;uiState.dayCardOriginal=null;closeModal('dayModal');refreshAllDerivedViews();showToast('Keine Änderungen vorhanden.');return}
  const originalImport=IMPORTED_BY_DATE[key];let next;if(uiState.dayCardDraft.__deleteAll){next=originalImport?{date:key,entries:[],pauseMinutes:0,absence:null,absenceCode:null,note:'',holiday:null,absenceNote:'',edited:true,importCleared:true,modifiedAt:new Date().toISOString(),archived:Number(key.slice(0,4))<new Date().getFullYear()}:null}else if(originalImport&&JSON.stringify(candidate)===JSON.stringify(originalImport))next=clone(originalImport);else{candidate.date=key;candidate.edited=true;candidate.modifiedAt=new Date().toISOString();candidate.archived=Number(key.slice(0,4))<new Date().getFullYear();next=candidate}
  if(!commitUxDay(key,next))return;uiState.cursorDate=parseDateKey(key);uiState.dayCardDraft=null;uiState.dayCardOriginal=null;closeModal('dayModal');refreshAllDerivedViews();showToast('Tag gespeichert. Tagessaldo und Zeitkonto wurden aktualisiert.')
}
function concreteAbsenceStatus(d){
  const code=dayAbsenceCode(d),half=absenceDuration(d)==='half';
  if(d?.holiday)return d.holiday;
  if(code==='vacation')return half?'½ Tag Urlaub':'Urlaub';
  if(code==='sick')return half?'½ Tag Krankheit':'Krankheit';
  if(code==='timeOff')return half?'½ Tag Zeitausgleich':(String(d?.absence||'').toLowerCase().includes('gleit')?'Gleittag':'Zeitausgleich');
  if(code==='free')return half?'½ Tag frei':(d?.absence||'Frei');
  if(code==='holiday')return d?.holiday||'Feiertag';
  if(d?.absence)return half?`½ Tag ${d.absence}`:d.absence;
  return'';
}
function weekDayStatus(d){
  const absence=concreteAbsenceStatus(d),entries=d?.entries||[];
  if(absence)return entries.length?`${absence} + Arbeitszeit`:absence;
  return !entries.length&&scheduledTargetMinutes(d.date)===0?'Arbeitsfrei':dayStatus(d);
}
function weekDayStatusClass(d,status){
  if(d.absence&&(d.entries||[]).length&&absenceDuration(d)==='full'&&dayAbsenceCode(d)!=='holiday'||calculateDay(d).incomplete||calculateDay(d).missing)return'warning';
  if(concreteAbsenceStatus(d)||status==='Vollständig')return'success';
  if(['Keine Buchung','Kommen fehlt','Gehen fehlt','Unvollständig','Abwesenheit + Arbeitszeit'].includes(status)||status.includes('fehlt'))return'warning';
  return'neutral';
}
function renderWeekView(k){renderPeriod86('week',k);renderTimesContext()}
function legacyVacationQuota91(d,year){if(!d||dayAbsenceCode(d)!=='vacation')return null;if(d.vacationQuotaSource)return d.vacationQuotaSource;if(Number(year)===2026&&d.date>='2026-01-07'&&d.date<='2026-01-28')return'carryover-2025';return`annual-${year}`}
function vacationQuotaSourceForDay(d,year){if(!d||dayAbsenceCode(d)!=='vacation')return null;if(Number(year)<2027)return legacyVacationQuota91(d,year);const a=vacationAllocations91(Number(year))[d.date];return a?.carry>0?(a.annual>0?'mixed-'+year:'carryover-'+(year-1)):'annual-'+year}
function vacationQuotaLabel(source,year){if(source==='mixed-'+year)return 'Übertrag '+(year-1)+' + Anspruch '+year;if(source===`carryover-${Number(year)-1}`)return`Übertrag ${Number(year)-1}`;if(String(source||'').startsWith('carryover-'))return`Übertrag ${String(source).slice(10)}`;return`Anspruch ${year}`}

function vacationGuardStatus(year,q=vacationMetricsForYear(year)){const issues=[];for(const r of q.records)for(const d of r.days){const wd=parseDateKey(d.date).getDay();if(wd===0||wd===6)issues.push(`${formatDate(d.date,{day:'2-digit',month:'2-digit'})}: Wochenende`);if(d.holiday)issues.push(`${formatDate(d.date,{day:'2-digit',month:'2-digit'})}: Feiertag`);if((d.entries||[]).length)issues.push(`${formatDate(d.date,{day:'2-digit',month:'2-digit'})}: Arbeitsbuchung`)}if(year>=2027){const st=carryStatus91(year,q);if(st.pending)issues.push('Urlaubsübertrag noch nicht bestätigt');if(st.changed)issues.push('Vorjahresstand geändert; Übertrag prüfen');if(st.expired)issues.push(formatVacationDays(q.carryPending)+' Übertrag nach Fristablauf zur Prüfung');if(st.expiring)issues.push('Frist für verbleibenden Übertrag endet innerhalb von 30 Tagen');if(q.annualRemaining<0)issues.push('Jahresanspruch überschritten; Resturlaub nur bis zur Frist nutzbar');}if(q.totalRemaining<0)issues.push(`Urlaubskonto um ${formatVacationDays(Math.abs(q.totalRemaining))} überschritten`);return issues.length?{ok:false,text:`${issues.length} Auffälligkeit${issues.length===1?'':'en'} prüfen`,issues}:{ok:true,text:`Planung plausibel · ${formatVacationNumber(q.totalRemaining)} Tage verfügbar${q.carryRemaining>0?` · ${formatVacationNumber(q.carryRemaining)} T. Übertrag ${year-1} offen`:''}`,issues:[]}}
function vacationRecordQuotaLabel(r,year){if(Number(year)<2027)return[...new Set(r.days.map(d=>vacationQuotaLabel(vacationQuotaSourceForDay(d,year),year)))].join(' + ');const a=vacationAllocations91(Number(year));let carry=0,annual=0;for(const d of r.days){carry+=a[d.date]?.carry||0;annual+=a[d.date]?.annual||0}return [carry?formatVacationNumber(carry)+' T. Übertrag '+(year-1):'',annual?formatVacationNumber(annual)+' T. Anspruch '+year:''].filter(Boolean).join(' + ')}


function renderVacationManager(){const host=$('vacationManagerList'),sel=$('vacationManagerYear');if(!host||!sel)return;const year=Number(sel.value)||new Date().getFullYear(),records=vacationRecordsForYear(year);host.innerHTML=records.length?records.map((r,i)=>`<article class="vacation-manager-row"><div><b>${vacationRecordLabel(r)}</b><span>${r.status==='planned'?'Geplant':r.status==='taken'?'Genommen':'Teilweise'} · ${formatVacationDays(r.units)}</span><small class="vacation-quota-source">${esc(vacationRecordQuotaLabel(r,year))}</small>${r.note?`<small>${esc(notePreview(r.note,90))}</small>`:''}</div><div><button type="button" data-vacation-edit="${i}">Bearbeiten</button><button type="button" class="delete" data-vacation-delete="${i}">Löschen</button></div></article>`).join(''):'<div class="vacation-empty">Für dieses Jahr sind keine Urlaube eingetragen.</div>';host.querySelectorAll('[data-vacation-edit]').forEach(b=>b.addEventListener('click',()=>{const r=records[Number(b.dataset.vacationEdit)];closeModal('vacationManagerModal');openAbsenceEditorForDay(r.from,r.days[0].absenceGroupId?'group':'day')}));host.querySelectorAll('[data-vacation-delete]').forEach(b=>b.addEventListener('click',()=>{const r=records[Number(b.dataset.vacationDelete)],scope=r.days[0].absenceGroupId&&r.days.length>1?'group':'day';closeModal('vacationManagerModal');openAbsenceEditorForDay(r.from,scope);setTimeout(()=>deleteAbsenceForDay(r.from,scope),60)}))}
function vacationReportRows(year){return reportPresentation(buildVacationReportModel(year)).sections[0].rows}



function openMobileReportFor(type,key,monthKey=null){
 uiState.mobileWeekMonth=type==='week'?monthKey:null;
 uiState.mobileReportType=type;
 if(type==='day'||type==='week'){uiState.mobileReportDate=type==='week'?dateKey(weekStart(key)):key}
 else{uiState.mobileReportYear=Number(String(key).slice(0,4));uiState.mobileReportMonth=Number(String(key).slice(5,7))-1||0}
 $('mobileReport').classList.add('open');$('mobileReport').setAttribute('aria-hidden','false');document.body.classList.add('preview-open');renderMobileReport();document.querySelector('.mobile-report-scroll')?.scrollTo(0,0);
}
function openMobileReport(type){
 const key=type==='month'?$('reportMonth').value||todayKey().slice(0,7):type==='vacation'?$('vacationYear').value||todayKey().slice(0,4):$('reportYear').value||todayKey().slice(0,4);openMobileReportFor(type,key);
}
function shiftMobileReport(delta){
 const t=uiState.mobileReportType;
 if(t==='overall')return;
 if(t==='week'&&uiState.mobileWeekMonth)return;
 if(t==='day'||t==='week'){
  const key=addDays(parseDateKey(uiState.mobileReportDate),delta*(t==='week'?7:1)),min=t==='week'?dateKey(weekStart(TRACKING_START_DATE)):TRACKING_START_DATE,max=t==='week'?dateKey(weekStart(todayKey())):todayKey();if(key<min||key>max)return;uiState.mobileReportDate=key;
 }else if(t==='month'){const d=new Date(uiState.mobileReportYear,uiState.mobileReportMonth+delta,1),key=dateKey(d).slice(0,7);if(key>todayKey().slice(0,7)||key<TRACKING_START_DATE.slice(0,7))return;uiState.mobileReportYear=d.getFullYear();uiState.mobileReportMonth=d.getMonth()}
 else{const y=uiState.mobileReportYear+delta;if(y>(t==='vacation'?Math.max(...vacationYearOptions()):new Date().getFullYear())||y<earliestYear())return;uiState.mobileReportYear=y}
 renderMobileReport();document.querySelector('.mobile-report-scroll')?.scrollTo(0,0);
}
function openTodayQuickCard(){const d=dayObject(todayKey());$('todayQuickPause').value=String(Math.max(0,Number(d.pauseMinutes)||0));$('todayQuickComment').value=d.note||'';openModal('todayQuickModal')}
function saveTodayQuickCard(){const pause=Number($('todayQuickPause').value);if(!Number.isInteger(pause)||pause<0||pause>1440){showToast('Pause prüfen');return}const k=todayKey(),d=clone(dayObject(k));const calc=calculateDay(d),valid=validateEntries(d.entries),note=$('todayQuickComment').value.trim();if(valid.complete&&valid.plausible&&pause>calc.gross){showToast('Pause darf die Arbeitszeit nicht überschreiten');return}if(pause===(Number(d.pauseMinutes)||0)&&note===(d.note||'')){closeModal('todayQuickModal');return}d.pauseMinutes=pause;d.note=note;d.edited=true;d.modifiedAt=new Date().toISOString();if(!commitUxDay(k,d))return;closeModal('todayQuickModal');refreshAllDerivedViews();showToast('Pause und Kommentar gespeichert')}
guardedModalIds.add('todayQuickModal');


/* Urlaubsgraph aufgeräumt, breiter und mit Restbalken */
function vacationYearOptions(){
  const entitlementYears=Object.keys(vacationEntitlements()||{}).map(Number).filter(Number.isFinite);
  const recordYears=Object.keys(state.days||{}).filter(k=>dayAbsenceCode(state.days[k])==='vacation').map(k=>Number(String(k).slice(0,4))).filter(Number.isFinite);
  const minYear=Math.min(2022, earliestYear(), ...(entitlementYears.length?entitlementYears:[2022]), ...(recordYears.length?recordYears:[2022]));
  const maxYear=Math.max(new Date().getFullYear()+1,...(entitlementYears.length?entitlementYears:[new Date().getFullYear()]), ...(recordYears.length?recordYears:[new Date().getFullYear()]));
  const years=[];
  for(let y=maxYear;y>=minYear;y--)years.push(y);
  return years;
}
function vacationChartLabelShort(key){return ['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'][key]||'Verf.'}
function vacationChartLabelLong(key){return ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'][key]||'Verfügbar'}
function vacationChartAxis(rawMax){const a=chartScale89([0,Math.max(0,Number(rawMax)||0)],'days');return {max:a.max,step:a.step,ticks:[...a.ticks].reverse()};}
function renderVacationOverview(){
  const yearSel=$('vacationYear');
  if(!yearSel)return;
  const years=vacationYearOptions();
  const fallbackYear=new Date().getFullYear();
  let selected=Number(yearSel.value)||fallbackYear;
  if(!years.includes(selected))selected=fallbackYear;
  yearSel.innerHTML=years.map(y=>`<option value="${y}">${y}</option>`).join('');
  yearSel.value=String(selected);
  const summary=vacationResultForYear(selected);
  const breakdown=summary;
  if(uiState.vacationChartSelection.year!==selected)uiState.vacationChartSelection={year:selected,month:null};
  if($('vacationQuotaSummary'))$('vacationQuotaSummary').innerHTML=carryNotice91(selected,summary);
  if($('vacationGuard'))$('vacationGuard').innerHTML=selected>=2027&&!summary.guard.ok?'<div class="carry-guard91">'+summary.guard.issues.map(i=>'<p>'+esc(i)+'</p>').join('')+'</div>':'';
  const monthData=summary.months;
  const extraBar={key:'remaining',month:null,taken:0,planned:0,remaining:Math.max(0,breakdown.totalRemaining),total:Math.max(0,breakdown.totalRemaining)};
  const chartItems=[...monthData.map(item=>({...item,key:item.month})),extraBar];
  const rawMax=Math.max(0,...chartItems.map(item=>item.total));
  const axis=vacationChartAxis(rawMax);
  const axisMax=axis.max;
  const ticks=[...axis.ticks].reverse();
  const bars=chartItems.map(item=>{
    const takenPct=Math.max(0,Math.min(100,item.taken/axisMax*100));
    const plannedPct=Math.max(0,Math.min(100,item.planned/axisMax*100));
    const remainingPct=Math.max(0,Math.min(100,(item.remaining||0)/axisMax*100));
    const totalPct=Math.max(0,Math.min(100,item.total/axisMax*100));
    const isRemaining=item.key==='remaining';
    const selectedMonth=!isRemaining && uiState.vacationChartSelection.month===item.month;
    const selectedOverall=isRemaining && uiState.vacationChartSelection.month===null;
    const isSelected=selectedMonth||selectedOverall;
    const value=item.total>0?formatVacationNumber(item.total):'';
    const parts=isRemaining
      ? `<i class="remaining" style="height:${remainingPct}%"></i>`
      : `${item.taken>0?`<i class="taken" style="height:${takenPct}%"></i>`:''}${item.planned>0?`<i class="planned" style="height:${plannedPct}%"></i>`:''}`;
    const aria=isRemaining
      ? `Verfügbar: ${formatVacationDays(item.total)}`
      : `${vacationChartLabelLong(item.month)}: ${formatVacationDays(item.taken)} genommen, ${formatVacationDays(item.planned)} geplant`;
    return `<button type="button" class="vacation-month ${isSelected?'selected':''} ${isRemaining?'overall-bar':''}" data-vacation-key="${isRemaining?'remaining':item.month}" aria-pressed="${isSelected}" aria-label="${esc(aria)}"><span class="vacation-plot"><span class="vacation-value" style="--vacation-total:${totalPct}%">${esc(value)}</span><span class="vacation-bars"><span class="vacation-stack">${parts}</span></span></span><b>${esc(isRemaining?'Verf.':vacationChartLabelShort(item.month))}</b></button>`;
  }).join('');
  $('vacationChart').setAttribute('aria-label','Urlaubsverlauf Januar bis Dezember mit verbleibendem Urlaub');
  $('vacationChart').innerHTML=`<div class="vacation-axis" aria-hidden="true">${ticks.map(v=>`<span style="top:${(axisMax-v)/axisMax*100}%">${formatVacationNumber(v)} T.</span>`).join('')}</div><div class="vacation-gridlines" aria-hidden="true">${ticks.map(v=>`<i style="top:${(axisMax-v)/axisMax*100}%"></i>`).join('')}</div><div class="vacation-months">${bars}</div>`;
  $('vacationChart').querySelectorAll('[data-vacation-key]').forEach(button=>button.addEventListener('click',()=>{
    const key=button.dataset.vacationKey;
    uiState.vacationChartSelection={year:selected,month:key==='remaining'?null:(uiState.vacationChartSelection.month===Number(key)?null:Number(key))};
    renderVacationOverview();
  }));
  renderVacationDetail(selected,summary,monthData);
  renderVacationManager();
}


/* Urlaub: geplant separat und Kategorien farblich eindeutig */

function renderVacationDetail(year,s,monthData){
  const q=s&&Array.isArray(s.months)?s:vacationResultForYear(year),month=uiState.vacationChartSelection.month,detail=$('vacationDetail');
  if(!detail)return;
  if(month===null){
    detail.innerHTML=`<h3>Urlaubskonto ${year}</h3>
      <div><span>Übertrag ${year-1}</span><strong>${formatVacationDays(q.ent.carryover)}</strong></div>
      <div><span>Übertrag verbraucht</span><strong>${formatVacationDays(q.carryTaken)}</strong></div>
      ${q.carryPlanned?`<div><span>Übertrag geplant</span><strong class="planned-value">${formatVacationDays(q.carryPlanned)}</strong></div>`:''}
      <div><span>Übertrag verbleibend</span><strong class="${q.carryRemaining<0?'red':'green'}">${formatVacationDays(q.carryRemaining)}</strong></div>
      ${q.carryPending?`<div><span>Übertrag zur Fristprüfung</span><strong class="red">${formatVacationDays(q.carryPending)}</strong></div>`:''}${q.carryForfeited?`<div><span>Verfall bestätigt</span><strong>${formatVacationDays(q.carryForfeited)}</strong></div>`:''}
      <div><span>Anspruch ${year}</span><strong>${formatVacationDays(q.ent.days)}</strong></div>
      <div><span>Anspruch verbraucht</span><strong>${formatVacationDays(q.annualTaken)}</strong></div>
      <div><span>Anspruch geplant</span><strong class="annual-planned-value">${formatVacationDays(q.annualPlanned)}</strong></div>
      <div><span>Anspruch verbleibend</span><strong class="${q.annualRemaining<0?'red':'green'}">${formatVacationDays(q.annualRemaining)}</strong></div>
      <div class="vacation-total-row"><span>Gesamt verbleibend</span><strong class="${q.totalRemaining<0?'red':'available-value'}">${formatVacationDays(q.totalRemaining)}</strong></div>`;
    return;
  }
  const range=vacationMonthRange(year,month),m=monthData[month],affected=q.records.filter(r=>r.days.some(d=>d.date>=range.from&&d.date<=range.to)),remaining=m.remainingAfter;
  detail.innerHTML=`<div class="vacation-detail-head"><h3>${new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric'}).format(new Date(year,month,1))}</h3><button type="button" class="vacation-overall-link" id="vacationShowOverall">Gesamtkonto</button></div><div><span>Genommen</span><strong>${formatVacationDays(m.taken)}</strong></div><div><span>Geplant</span><strong class="planned-value">${formatVacationDays(m.planned)}</strong></div><div class="vacation-periods"><span>Zeiträume / Kontingent</span><strong>${affected.length?affected.map(r=>`${vacationRecordLabel(r)} · ${vacationRecordQuotaLabel(r,year)}`).join('<br>'):'Keine'}</strong></div><div><span>Gesamt verfügbar danach</span><strong class="${remaining<0?'red':'available-value'}">${formatVacationDays(remaining)}</strong></div>`;
  $('vacationShowOverall').addEventListener('click',()=>{uiState.vacationChartSelection={year,month:null};renderVacationOverview()});
}

/* Application bootstrap: static event bindings are grouped by feature and registered once. */
function bindVacationUiEvents(){
  $('vacationYear')?.addEventListener('change',renderVacationOverview);
  $('openVacationEntitlementBtn')?.addEventListener('click',()=>openVacationEntitlement(new Date().getFullYear()));
  $('vacationEntitlementYear')?.addEventListener('change',loadVacationEntitlementFields);
  $('vacationEntitlementDays')?.addEventListener('input',updateVacationEntitlementSummary);
  $('vacationCarryoverDays')?.addEventListener('input',updateVacationEntitlementSummary);
  $('saveVacationEntitlement')?.addEventListener('click',saveVacationEntitlement);
  $('loadExistingAbsenceBtn')?.addEventListener('click',loadExistingAbsenceFromForm);
  $('openVacationManager')?.addEventListener('click',()=>openVacationManagerView());
  $('vacationManagerYear')?.addEventListener('change',renderVacationManager);
  $('vacationManagerAdd')?.addEventListener('click',()=>openNewAbsence('vacation',`${$('vacationManagerYear').value}-01-01`));
  $('vacationReportBtn')?.addEventListener('click',()=>openMobileReport('vacation'));
}
function bindDayMenuEvents(){
  $('dayMenuButton')?.addEventListener('click',event=>{
    event.stopPropagation();
    const pop=$('dayMenuPopover'),opening=pop.hidden;
    closeDayCockpitMenu();
    if(opening){renderDayCockpitMenu();pop.hidden=false;$('dayMenuButton').setAttribute('aria-expanded','true')}
  });
  $('dayMenuPopover')?.addEventListener('click',event=>event.stopPropagation());
  document.addEventListener('click',closeDayCockpitMenu);
}
function bindTodayQuickEvents(){
  $('quickFullDayStart')?.addEventListener('click',()=>openFullDayForDate(uiState.quickContextDate));
  $('todayQuickBtn')?.addEventListener('click',openTodayQuickCard);
  $('todayQuickSave')?.addEventListener('click',saveTodayQuickCard);
}


function seedLocalIsNewer(local,exportedAt){
 const limit=Date.parse(exportedAt);
 if(Date.parse(local.settings?.lastActivityAt||'')>limit)return true;
 return Object.values(local.days||{}).some(d=>[d.modifiedAt,d.absenceUpdatedAt,d.absenceCreatedAt,...(d.entries||[]).flatMap(e=>[e.createdAt,e.editedAt])].some(t=>Date.parse(t||'')>limit));
}

function seedCanonical(v){return JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x)}
function seedIsPristine(local){
 if(seedLocalIsNewer(local,PRIVATE_SEED.exportedAt))return false;
 const fresh=migrateState(null);
 const clean=days=>Object.fromEntries(Object.entries(days||{}).filter(([k,d])=>!(d.generatedHoliday&&!d.edited&&!d.modifiedAt&&!d.note&&!d.absenceNote&&!d.entries?.length)));
 if(seedCanonical(clean(local.days))!==seedCanonical(clean(fresh.days)))return false;
 const skip=new Set(['lastEditedDay','lastActivityAt','lastExternalBackupAt','privateSeedId','countdownCelebratedDate']);
 const config=s=>Object.fromEntries(Object.entries(s||{}).filter(([k])=>!skip.has(k)));
 return seedCanonical(config(local.settings))===seedCanonical(config(fresh.settings));
}

function seedCandidate(payload,local){
 const result=validateBackupEnvelope(payload);
 if(payload.exportedAt!==PRIVATE_SEED.exportedAt||result.meta.days!==1148||result.meta.entries!==1972)throw new Error('Datenstand stimmt nicht mit der freigegebenen Sicherung überein.');
 if(!seedIsPristine(local))throw new Error('Auf diesem Gerät sind neuere Änderungen vorhanden. Sie bleiben unverändert.');
 const next=migrateState(clone(result.state));next.settings.privateSeedId=PRIVATE_SEED.id;return next;
}
function showPrivateSeed(){
 if(state.settings.privateSeedId===PRIVATE_SEED.id){showToast('Dezember-Datenbestand ist bereits übernommen.');return}
 if(!seedIsPristine(state)){showToast('Neuere lokale Daten bleiben erhalten.');return}
 $('privateSeedError').hidden=true;$('privateSeedCode').value='';openModal('privateSeedModal');
}
async function applyPrivateSeed(code){
 const error=$('privateSeedError'),button=$('privateSeedApply');error.hidden=true;
 if(state.settings.privateSeedId===PRIVATE_SEED.id){closeModal('privateSeedModal');return}
 if(button.disabled)return;button.disabled=true;
 try{
  code=String(code||'').trim().replace(/\s/g,'');if(!/^[a-f0-9]{64}$/i.test(code))throw new Error('Bitte den vollständigen 64-stelligen Freischaltcode eingeben.');
  if(!globalThis.crypto?.subtle)throw new Error('Bitte die sichere HTTPS-Adresse in Safari öffnen.');
  const bytes=v=>Uint8Array.from(v.match(/../g),x=>parseInt(x,16));
  const key=await crypto.subtle.importKey('raw',bytes(code),{name:'AES-GCM'},false,['decrypt']);
  let decrypted;try{decrypted=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(PRIVATE_SEED.iv)},key,Uint8Array.from(atob(PRIVATE_SEED.ciphertext),c=>c.charCodeAt(0)))}catch(_e){throw new Error('Der Freischaltcode ist ungültig oder die Datei ist beschädigt.')}
  const payload=JSON.parse(new TextDecoder().decode(decrypted)),previous=state;
  const next=seedCandidate(payload,previous);
  state=next;try{ensureHolidayYears();if(!saveState({force:true}))throw new Error('Speichern fehlgeschlagen. Der bisherige Datenstand bleibt erhalten.')}catch(e){state=previous;calculationCache=null;calculationRevision++;throw e}
  $('privateSeedCode').value='';closeModal('privateSeedModal');refreshAllDerivedViews();renderVacationOverview();showToast('Aktueller Dezember-Datenbestand übernommen');
 }catch(e){error.textContent=e.message||'Übernahme fehlgeschlagen';error.hidden=false}finally{button.disabled=false}
}
function handlePrivateSeedRequest(freshInstall=false){
 const hash=location.hash.match(/^#seed=([a-f0-9]{64})$/i),code=hash?.[1],requested=!!hash||location.hash==='#import';
 if(requested){try{history.replaceState(null,'',location.pathname+location.search)}catch(_e){}}
 if(!freshInstall&&!requested)return;
 if(state.settings.privateSeedId===PRIVATE_SEED.id){if(requested)showToast('Dezember-Datenbestand ist bereits übernommen.');return}
 if(!seedIsPristine(state)){if(requested)showToast('Vorhandener lokaler Datenstand bleibt unverändert.');return}
 showPrivateSeed();if(code)applyPrivateSeed(code);
}
function bindPrivateSeed(freshInstall=false){
 $('privateSeedApply').addEventListener('click',()=>applyPrivateSeed($('privateSeedCode').value));
 $('privateSeedCode').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();applyPrivateSeed(e.target.value)}});
 $('privateSeedRestore').addEventListener('click',()=>{closeModal('privateSeedModal');$('jsonRestoreBtn').click()});
 window.addEventListener('hashchange',()=>handlePrivateSeedRequest(false));
 handlePrivateSeedRequest(freshInstall);
}


function initApp(){
  const freshInstall=lastSavedFingerprint===null&&!storageNotice;
  init();
  bindVacationUiEvents();
  bindExtendedUiEvents();
  bindDayMenuEvents();
  bindTodayQuickEvents();
  renderVacationOverview();
  bindPrivateSeed(freshInstall);

  bindUx579();rollover91.ready=true;rollover91.date=todayKey();rolloverTick91();if(storageNotice)setTimeout(()=>showToast(storageNotice),250);
}

/* V5.78 – local UI and derived, non-persistent minimum-break scenario. */
function timelineSignature86(entries=[]){return JSON.stringify(entries.map(e=>[e.type,e.actual,e.logged]))}
function timelineRolls86(entries=[]){return entries.some((e,i)=>i>0&&['actual','logged'].some(field=>isClock(entries[i-1][field])&&isClock(e[field])&&minutes(entries[i-1][field])-minutes(e[field])>=360))}
function verifyChangedTimeline86(k,original,candidate){
 if(!candidate)return true;const entries=candidate.entries||[],sig=timelineSignature86(entries);if(sig===timelineSignature86(original?.entries||[]))return true;
 if(k>todayKey()&&entries.length){showToast('Zukünftige Arbeitszeitbuchungen sind gesperrt.');return false}
 const a=normalizedEntryTimeline(entries,'actual'),l=normalizedEntryTimeline(entries,'logged');if(a?.length>1&&a.at(-1)-a[0]>1440||l?.length>1&&l.at(-1)-l[0]>1440){showToast('Buchungsfolge über 24 Stunden; bitte aufteilen.');return false}
 if(timelineRolls86(entries)){if(!confirm('Diese Buchungsfolge enthält einen Wechsel über Mitternacht. Sind Reihenfolge und Datum korrekt? Die Arbeitszeit wird dem ausgewählten Kalendertag zugeordnet.'))return false;candidate.overnightConfirmation86={signature:sig,confirmedAt:new Date().toISOString()}}
 else delete candidate.overnightConfirmation86;return true;
}
function commitUxDay(k,candidate){
 const original=state.days[k],settings=clone(state.settings);if(!verifyChangedTimeline86(k,original,candidate))return false;
 if(candidate)state.days[k]=candidate;else delete state.days[k];
 state.settings.lastEditedDay=k;state.settings.lastActivityAt=new Date().toISOString();
 if(saveState())return true;
 if(original)state.days[k]=original;else delete state.days[k];
 state.settings=settings;calculationCache=null;calculationRevision++;return false;
}
function minimumPauseComparison(net,pause,diff){
 const required=minimumBreakMinutes(net),extra=Math.min(Math.max(0,net),Math.max(0,required-pause));
 return{net,pause,required,extra,shadowNet:net-extra,diff,shadowDiff:diff-extra};
}
function dayPauseComparison(k,cutoff=todayKey()){
 const d=dayObject(k),c=calculateDay(d,cutoff);
 const valid=!!c.complete&&!!c.plausible&&!c.incomplete&&!!d.entries?.length;
 const r=minimumPauseComparison(c.net,valid?c.appliedPause+derivedBookingPauseMinutes(d.entries):0,c.diff);
 return{...r,date:k,valid,excluded:!!c.incomplete||!!c.missing};
}
function pauseComparisonRange(from,to,cutoff=todayKey()){
 const end=to<cutoff?to:cutoff,start=from>TRACKING_START_DATE?from:TRACKING_START_DATE;
 const sum={net:0,shadowNet:0,diff:0,shadowDiff:0,extra:0,affected:0,excluded:0};
 if(start>end)return sum;
 for(const k of dateRange(start,end)){
   const r=dayPauseComparison(k,cutoff);
   for(const prop of ['net','shadowNet','diff','shadowDiff','extra'])sum[prop]+=r[prop];
   if(r.extra>0)sum.affected++;if(r.excluded)sum.excluded++;
 }
 return sum;
}
function todayWidgetFacts(d,now=new Date()){
 const k=d.date||todayKey(),entries=d.entries||[],active=entries.at(-1)?.type==='in',hasEntries=!!entries.length;
 const target=targetMinutesForDate(k,d),manual=Math.max(0,Number(d.pauseMinutes)||0),booking=derivedBookingPauseMinutes(entries);
 const c=calculateDay(d,k),plausible=validateEntries(entries).plausible;
 let workGross=c.gross,net=c.net,diff=c.diff,valid=hasEntries&&c.complete&&c.plausible;
 if(active&&plausible){
   const roundedNow=new Date(now.getTime());roundedNow.setMinutes(Math.floor(now.getMinutes()/5)*5,0,0);
   workGross=liveGrossMinutes(d,roundedNow);net=Math.max(0,workGross-manual);diff=net-target;
   valid=manual<=workGross;
 }
 if(!hasEntries){workGross=0;net=0;diff=c.diff;valid=!c.missing&&!c.incomplete}
 return{target,manual,booking,pause:manual+booking,workGross,gross:workGross+booking,net,diff,valid,active,hasEntries};
}
function widgetMode(d,v){
 if(hasFullAbsence(d))return 'absence';
 if(v.active)return 'active';
 if(v.hasEntries)return 'closed';
 if(v.target===0)return 'free';
 return 'before';
}
function widgetIndexAtVisibility(position,current){let index=Math.max(0,Math.min(3,Number(current)||0));while(index<3&&position-index>=.55-1e-9)index++;while(index>0&&index-position>=.55-1e-9)index--;return index}
function setTodayWidget(index){
 const selected=Math.max(0,Math.min(3,Number(index)||0)),host=$('todayWidgetContent');
 if(host?.clientWidth)host.scrollTo({left:selected*host.clientWidth,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 else{uiState.widgetIndex=selected;renderTodayWidget(false)}
}
function widgetValue(n,signed=true){return esc(formatDuration(n,{signed}))+' h'}
function renderTodayWidget(allowCelebrate=true){
 const card=$('workCountdown'),host=$('todayWidgetContent'),dots=$('todayWidgetDots');
 if(!card||!host||!dots)return;
 const enabled=state.settings.todayWidgetEnabled!==false;
 card.hidden=!enabled;
 if(!enabled){uiState.widgetStatusKey=null;return}
 const d=dayObject(todayKey()),v=todayWidgetFacts(d),mode=widgetMode(d,v),snap=countdownSnapshot(d);
 const key=todayKey()+'|'+mode,reset=uiState.widgetStatusKey!==key;
 if(reset){uiState.widgetStatusKey=key;uiState.widgetIndex=0}
 const selected=uiState.widgetIndex||0;
 card.classList.remove('pause-open');card.classList.remove('goal');
 if(reset||uiState.widgetWidth!==host.clientWidth){
   uiState.widgetWidth=host.clientWidth;
   if(host.clientWidth)host.scrollLeft=selected*host.clientWidth;
 }
 const provisional=v.active?' · vorläufig':'';
 const metric=(label,value,positive=false)=>'<div class="widget-metric"><strong'+(positive&&value.startsWith('+')?' class="widget-positive"':'')+'>'+value+'</strong><small>'+label+'</small></div>';
 for(let index=0;index<4;index++){
 let content='';
 if(index===0){
   if(mode==='absence'){
     const key=todayKey()+'|'+calculationRevision;
     if(dayAbsenceCode(d)==='vacation'&&uiState.widgetVacation?.key!==key)uiState.widgetVacation={key,remaining:vacationMetricsForYear(Number(todayKey().slice(0,4))).totalRemaining};
     const detail=dayAbsenceCode(d)==='vacation'?'Verfügbarer Urlaub: '+esc(formatVacationDays(uiState.widgetVacation.remaining)):'Tagessoll '+widgetValue(v.target,false);
     content='<div class="widget-copy"><small>Heute</small><strong>'+esc(d.absence||'Abwesenheit')+'</strong><span>'+detail+'</span></div>'
   }
   else if(mode==='free'){content='<div class="widget-copy"><small>Heute</small><strong>Arbeitsfreier Tag</strong><span>Buchungen weiterhin möglich</span></div>'}
   else if(snap.achieved){content='<div class="widget-copy"><small>Tagesziel erreicht</small><strong>'+widgetValue(snap.overtime)+'</strong><span>Zusätzliche Arbeitszeit heute'+provisional+'</span></div><div class="widget-ring reached" aria-label="Tagesziel erreicht">✓</div>'}
   else if(mode==='before'){content='<div class="widget-copy"><small>Heutige Sollzeit</small><strong>'+widgetValue(v.target,false)+'</strong><span>Countdown startet mit Kommen</span></div><div class="widget-ring" style="--pct:0%">0%</div>'}
   else if(!v.valid){content='<div class="widget-copy"><small>Tagesfortschritt</small><strong>Einträge prüfen</strong><span>Arbeitszeit noch nicht abschließend berechenbar</span></div>'}
   else{
     const now=snap.now,base=new Date(now.getTime());base.setSeconds(0,0);
     const lastIn=d.entries?.at(-1),startMin=lastIn?.type==='in'?minutes(lastIn.logged):0;
     const roundedNow=Math.floor((now.getHours()*60+now.getMinutes())/5)*5;
     const endMin=Math.ceil((Math.max(roundedNow,startMin)+snap.remainingWork)/5)*5;
     base.setHours(0,0,0,0);const projected=new Date(base.getTime()+endMin*60000);
     const end=projected.getDate()===now.getDate()?hm(projected)+' Uhr':'am Folgetag';
     const pct=Math.min(100,Math.floor(snap.progress*100));
     content='<div class="widget-copy"><small>'+(v.active?'Voraussichtlicher Feierabend':'Tagesstand')+'</small><strong>'+(v.active?end:widgetValue(v.net,false))+'</strong><span>Noch '+widgetValue(snap.remainingWork,false)+' Arbeitszeit</span></div><div class="widget-ring" style="--pct:'+pct+'%">'+pct+'%</div>';
   }
 }else if(index===1){
   content='<div class="widget-wide"><small>Heutige Arbeitszeit'+provisional+'</small><div class="widget-metrics three">'+metric('Brutto',widgetValue(v.workGross,false))+metric('Pause (man.)',widgetValue(v.manual,false))+metric('Netto',v.valid?widgetValue(v.net,false):'–')+'</div>'+(v.booking?'<span class="widget-foot">Buchungspausen bereits abgezogen: '+v.booking+' Min.</span>':'')+'</div>';
 }else if(index===2){
   const r=minimumPauseComparison(v.net,v.pause,v.diff);
   content='<div class="widget-wide"><small>Mindestpausenvergleich'+provisional+'</small><div class="widget-metrics">'+metric('Tatsächlich',v.valid?widgetValue(v.diff):'–')+metric('Hypothetisch',v.valid?widgetValue(r.shadowDiff):'–')+'</div><span class="widget-foot">Differenz: '+(v.valid?r.extra+' Min.':'–')+' · Details ›</span></div>';
 }else{
   const before=balanceBefore(todayKey());
   content='<div class="widget-wide"><small>Arbeitszeitkonto'+provisional+'</small><div class="widget-metrics">'+metric('Vor Tagesbeginn',widgetValue(before),true)+metric('Inklusive heute',v.valid?widgetValue(before+v.diff):'–',true)+'</div></div>';
 }
 const slide=$('widgetSlide'+index);
 if(slide){
   slide.classList.toggle('widget-goal',index===0&&snap.achieved&&mode!=='free'&&mode!=='absence');
   if(slide.dataset.content!==content){slide.innerHTML=content;slide.dataset.content=content}
   slide.setAttribute('aria-hidden',String(index!==selected));
   if(index===2){slide.setAttribute('role','button');slide.setAttribute('tabindex',selected===2?'0':'-1');slide.setAttribute('aria-label','Mindestpausenvergleich heute öffnen')}
 }
 }
 if(dots.dataset.index!==String(selected)){
   dots.dataset.index=String(selected);dots.querySelectorAll('button').forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===selected));b.classList.toggle('active',i===selected)});
 }
 if(allowCelebrate&&snap.achieved&&state.settings.todayWidgetEnabled)maybeCelebrateCountdown(snap);
}
function updateLiveDaySaldo(){
 const row=$('todayLiveSaldo');if(!row)return;
 const v=todayWidgetFacts(dayObject(todayKey())),b=row.querySelector('b');
 const txt=widgetValue(v.diff).replace(' h',' Std.');
 if(b&&b.textContent!==txt)b.textContent=txt;
 row.classList.toggle('positive',v.diff>0);row.classList.toggle('negative',v.diff<0);row.classList.toggle('neutral',v.diff===0);
}
function openMissingBooking(k){
 const d=dayObject(k),entries=d.entries||[],validation=validateEntries(entries);
 if(!isDateKey(k)||k>=todayKey()||hasFullAbsence(d)||!validation.plausible||(entries.length&&entries.at(-1).type!=='in')){openFullDayForDate(k);return}
 uiState.missingBookingDate=k;uiState.missingBookingOriginal=JSON.stringify(d);
 $('missingBookingContext').textContent=formatContextDate(k);
 $('missingInField').hidden=!!entries.length;$('missingIn').value='';
 $('missingOut').value='';$('missingBookingExisting').textContent=entries.length?'Letztes Kommen: '+(entries.at(-1).actual||entries.at(-1).logged):'Kommen und Gehen ergänzen';
 $('missingBookingError').hidden=true;openModal('missingBookingModal');
}
function saveMissingBooking(){
 const k=uiState.missingBookingDate,d=clone(dayObject(k)),error=$('missingBookingError');
 const fail=msg=>{error.hidden=false;error.textContent=msg};
 if(JSON.stringify(d)!==uiState.missingBookingOriginal)return fail('Dieser Tag wurde inzwischen verändert. Bitte erneut öffnen.');
 const values=d.entries.length?[['out',$('missingOut').value]]:[['in',$('missingIn').value],['out',$('missingOut').value]];
 if(values.some(([,v])=>!isClock(v)))return fail('Bitte alle fehlenden Uhrzeiten eintragen.');
 const stamp=new Date().toISOString();for(const [type,actual] of values)d.entries.push({type,actual,logged:roundLogged(actual,type),source:'manual',edited:true,createdAt:stamp});
 const validation=validateEntries(d.entries);
 if(!validation.complete||!validation.plausible||!calculateDay(d).plausible)return fail('Uhrzeiten, Reihenfolge und Pause prüfen. Dokumentierte Buchungen benötigen mindestens 5 Minuten Abstand.');
 d.edited=true;d.modifiedAt=stamp;if(!commitUxDay(k,d))return;
 closeModal('missingBookingModal');refreshAllDerivedViews();showToast('Fehlende Buchung ergänzt');
}
function flushDayEditorInput(){
 if(!uiState.dayCardDraft)return true;
 const cockpit=uiState.dayCockpit;
 if(!cockpit)return true;
 const pending=cockpit.inlineIndex===-1||dayCockpitPendingDirty();
 if(!pending)return true;
 const button=$('dayInlineSave')||$('dayPauseApply')||$('dayCommentApply')||$('dayAbsenceApplyInline');
 if(!button)return !dayCockpitPendingDirty();
 button.click();
 return uiState.dayCockpit.inlineIndex===null&&uiState.dayCockpit.panel===null;
}
function renderBackupReminder(){
 const button=$('backupReminder578');if(!button)return;
 const backup=Date.parse(state.settings.lastExternalBackupAt||''),now=Date.now();
 let last=Date.parse(state.settings.lastActivityAt||'')||0;
 for(const d of Object.values(state.days||{}))for(const t of [d.modifiedAt,d.absenceUpdatedAt,...(d.entries||[]).map(e=>e.createdAt)])last=Math.max(last,Date.parse(t||'')||0);
 const changed=Number.isFinite(backup)?last>backup:last>0;
 button.hidden=!(changed&&(!Number.isFinite(backup)||now-backup>=7*86400000));
}
function openPauseComparison(selection='all'){
 const period=$('shadowPeriod');period.value=selection==='day'?'day':'all';$('shadowDate').max=todayKey();$('shadowDate').value=todayKey();renderPauseComparison();openModal('shadowModal');
}
function renderPauseComparison(){
 const period=$('shadowPeriod').value,k=$('shadowDate').value||todayKey(),safe=isDateKey(k)?(k>todayKey()?todayKey():k):todayKey();
 let from=TRACKING_START_DATE,to=todayKey();
 if(period==='day')from=to=safe;
 if(period==='week'){from=dateKey(weekStart(safe));to=addDays(parseDateKey(from),6)}
 if(period==='month'){from=safe.slice(0,7)+'-01';const d=parseDateKey(from);to=dateKey(new Date(d.getFullYear(),d.getMonth()+1,0,12))}
 if(period==='year'){from=safe.slice(0,4)+'-01-01';to=safe.slice(0,4)+'-12-31'}
 $('shadowDateField').hidden=period==='all';
 from=from<TRACKING_START_DATE?TRACKING_START_DATE:from;to=to>todayKey()?todayKey():to;
 const sum=pauseComparisonRange(from,to),signed=n=>widgetValue(n),unsigned=n=>widgetValue(n,false);
 let provisional=false;
 if(period==='day'&&safe===todayKey()){
   const facts=todayWidgetFacts(dayObject(safe));
   if(facts.active&&facts.valid){const live=minimumPauseComparison(facts.net,facts.pause,facts.diff);Object.assign(sum,{net:live.net,shadowNet:live.shadowNet,diff:live.diff,shadowDiff:live.shadowDiff,extra:live.extra,affected:live.extra>0?1:0,excluded:0});provisional=true}
 }
 uiState.shadowSelection={from,to,period,sum,provisional};
 const row=(name,a,b)=>'<tr><th scope="row">'+name+'</th><td>'+a+'</td><td>'+b+'</td></tr>';
 const all=period==='all',bal=balanceThrough(todayKey());
 $('shadowResults').innerHTML='<div class="shadow-period-label">'+esc(formatContextDate(from<TRACKING_START_DATE?TRACKING_START_DATE:from))+' – '+esc(formatContextDate(to>todayKey()?todayKey():to))+(provisional?' · Vorläufig':'')+'</div><table class="shadow-table"><thead><tr><th></th><th>Tatsächlich</th><th>Hypothetisch</th></tr></thead><tbody>'+row('Netto',unsigned(sum.net),unsigned(sum.shadowNet))+row('Saldo',signed(sum.diff),signed(sum.shadowDiff))+(all?row('Zeitkonto',signed(bal),signed(bal-sum.extra)):'')+'</tbody></table><div class="shadow-details"><span>Rechnerische Pausendifferenz <b>'+unsigned(sum.extra)+'</b></span><span>Betroffene Tage <b>'+sum.affected+'</b></span><span>Offene / unvollständige Tage <b>'+sum.excluded+'</b></span></div>';
}
function shadowReportPresentation(selection){
 const {from,to,period,sum,provisional}=selection,signed=n=>formatDuration(n),unsigned=n=>formatDuration(n,{signed:false});
 const bal=balanceThrough(todayKey());
 const metrics=[['Nettoarbeitszeit tatsächlich',unsigned(sum.net)],['Nettoarbeitszeit hypothetisch',unsigned(sum.shadowNet)],['Zeitsaldo tatsächlich',signed(sum.diff)],['Zeitsaldo hypothetisch',signed(sum.shadowDiff)],['Rechnerische Pausendifferenz',unsigned(sum.extra)],['Betroffene Tage',String(sum.affected)],['Offene / unvollständige Tage',String(sum.excluded)]];
 if(period==='all')metrics.push(['Gesamtzeitkonto tatsächlich',signed(bal)],['Gesamtzeitkonto hypothetisch',signed(bal-sum.extra)]);
 return{kind:'shadow',title:'Mindestpausenvergleich – hypothetische Auswertung',subtitle:from+' bis '+to+(provisional?' · vorläufig':'')+' · Keine Änderung tatsächlicher Zeitbuchungen.',periodLabel:from+'_'+to,employeeName:state.settings.employeeName||'Arbeitszeit – persönliche Vergleichsrechnung',createdAt:new Date().toISOString(),signature:false,closingLabel:'Rechnerische Pausendifferenz',closingValue:unsigned(sum.extra),metrics,sections:[{title:'Methodik und Grenzen',columns:[{label:'Hinweis',width:780}],rows:[['Stufe nach dokumentierter tatsächlicher Nettozeit: über 6 h = 30 Min., über 9 h = 45 Min.; vorhandene manuelle und gebuchte Pausen werden angerechnet. Nur die Differenz wird hypothetisch abgezogen.'],['Keine Aussage zur Lage und Mindestlänge von Pausenabschnitten. Kein Nachweis der Einhaltung des Arbeitszeitgesetzes. Offene Tage werden nicht hypothetisch gekürzt. Tages-Livewerte sind vorläufig.']]}]};
}
function createShadowPdfFile(selection){
 const p=shadowReportPresentation(selection),blob=pdfBuildDocument(pdfReportPages(p));
 return new File([blob],'Arbeitszeit_Mindestpausenvergleich_'+p.periodLabel+'.pdf',{type:'application/pdf'});
}
async function shareShadowPdf(){
 try{if(!uiState.shadowSelection)return;const file=createShadowPdfFile(uiState.shadowSelection);
 if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){try{await navigator.share({files:[file]});return}catch(e){if(e?.name==='AbortError')return}}
 downloadBlob(file.name,file);
 }catch(e){showToast(e?.message||'PDF-Erstellung fehlgeschlagen')}
}
function bindUx579(){
 const card=$('workCountdown'),host=$('todayWidgetContent'),dots=$('todayWidgetDots');
 if(card&&host&&dots){
   dots.querySelectorAll('button').forEach((b,i)=>b.addEventListener('click',()=>setTodayWidget(i)));
   let down=null,draggedAt=0;
   const syncWidget=()=>{if(!host.clientWidth||card.hidden)return;const next=widgetIndexAtVisibility(host.scrollLeft/host.clientWidth,uiState.widgetIndex);if(next!==uiState.widgetIndex){uiState.widgetIndex=next;renderTodayWidget(false)}};
   host.addEventListener('scroll',syncWidget,{passive:true});
   host.addEventListener('touchstart',e=>{down=e.touches.length===1?e.touches[0].clientX:null},{passive:true});
   host.addEventListener('touchmove',e=>{if(down!==null&&e.touches.length&&Math.abs(e.touches[0].clientX-down)>10)draggedAt=Date.now()},{passive:true});
   const showDetail=()=>{if(uiState.widgetIndex===2&&Date.now()-draggedAt>400)openPauseComparison('day')};
   const detail=$('widgetSlide2');
   detail?.addEventListener('click',showDetail);
   detail?.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showDetail()}});
   card.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();setTodayWidget((uiState.widgetIndex||0)+(e.key==='ArrowRight'?1:-1))}});
 }
 document.querySelectorAll('[data-quick-pause]').forEach(b=>b.addEventListener('click',()=>{$('todayQuickPause').value=b.dataset.quickPause;$('todayQuickPause').dispatchEvent(new Event('input',{bubbles:true}))}));
 guardedModalIds.add('missingBookingModal');
 $('saveMissingBooking')?.addEventListener('click',saveMissingBooking);
 $('shadowOpen')?.addEventListener('click',()=>openPauseComparison());$('shadowPdf')?.addEventListener('click',shareShadowPdf);
 $('shadowPeriod')?.addEventListener('change',renderPauseComparison);
 $('shadowDate')?.addEventListener('change',renderPauseComparison);
 $('backupReminder578')?.addEventListener('click',()=>$('shareBackupBtn').click());
 renderBackupReminder();renderTodayWidget(false);
}

document.addEventListener('DOMContentLoaded',initApp);

