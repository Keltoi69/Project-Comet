// Merchant dates are presentation over Foundry's single world-time counter.
export const HOURS_PER_DAY=25;
export const DAY=HOURS_PER_DAY*3600;
export const LEGACY_DAY=24*3600;
export const MONTHS=Object.freeze([
 {name:'Wun-Struk',days:7,glyph:'|',meaning:'One-Stroke / First-Mark',note:'Starfall Week; old debts are struck.'},
 {name:'Tal',days:30,glyph:'||',meaning:'Tally',note:'Stock, scrap and new ledgers.'},
 {name:'Pak',days:31,glyph:'⊠',meaning:'Pack',note:'Bundling goods and lashing loads.'},
 {name:'Trak',days:30,glyph:'≡',meaning:'Track',note:'Peak caravan movement.'},
 {name:'Bart',days:31,glyph:'⇄',meaning:'Barter',note:'Heavy market exchange.'},
 {name:'Mezh',days:31,glyph:'⊢',meaning:'Measure',note:'Water, fuel, weights and scales.'},
 {name:'Bal',days:30,glyph:'⊥',meaning:'Balance',note:'Mid-cycle audit and debts.'},
 {name:'Hohd',days:31,glyph:'⊔',meaning:'Hold',note:'Caching, storage and guarding reserves.'},
 {name:'Boun',days:30,glyph:'⊡',meaning:'Bound',note:'Sealing crates and boundaries.'},
 {name:'Kloz',days:31,glyph:'✕',meaning:'Close',note:'Final annual quotas.'},
 {name:'Klef',days:31,glyph:'⋎',meaning:'Cleft',note:'Dual-year ledger notation begins.'},
 {name:'Naught',days:28,glyph:'∅',meaning:'Zero / Clear',note:'Terminal month; also Klear.'}
]);
export const YEAR_DAYS=MONTHS.reduce((n,m)=>n+m.days,0);
export const WEEKDAYS=['First Monday','Second Monday','Wednesday','Thursday','Friday','Saturday','Sunday'];
export const DEFAULT_CALENDAR={hoursPerDay:HOURS_PER_DAY,anchorWorld:0,anchorDay:0,anchorSecond:0,weekdays:WEEKDAYS,showWeekdays:true,custom:'',season:''};
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
export function ordinal(year,month,day){
 if(!integer(year,1,100000)||!integer(month,1,12)||!integer(day,1,MONTHS[month-1]?.days??0))throw Error('Invalid AS date.');
 return (year-1)*YEAR_DAYS+MONTHS.slice(0,month-1).reduce((n,m)=>n+m.days,0)+day-1;
}
export const daySeconds=c=>(c.hoursPerDay??24)*3600;
export function normalizeCalendar(c,{legacyReceipts=false}={}){
 // Null is the unset setting sentinel; missing field is a stored 0.12.17 anchor.
 return validateCalendar({...c,hoursPerDay:c.hoursPerDay===null?(legacyReceipts?24:25):(c.hoursPerDay??24)});
}
export function upgradeDayLength(c,world){
 if(daySeconds(c)!==LEGACY_DAY)throw Error('Only a legacy 24-hour anchor can be upgraded.');
 const d=calendarAt(world,c);
 return validateCalendar({...c,hoursPerDay:25,anchorWorld:world,anchorDay:d.absoluteDay,anchorSecond:d.second,legacyAnchor:{cutoverWorld:world,anchorWorld:c.anchorWorld,anchorDay:c.anchorDay,anchorSecond:c.anchorSecond}});
}
export function elapsedSeconds(minutes,hours,days,c=DEFAULT_CALENDAR){
 if([minutes,hours,days].some(n=>!integer(n,0,366*25*60)))throw Error('Use nonnegative whole time units.');
 const seconds=minutes*60+hours*3600+days*daySeconds(c);
 if(!integer(seconds,0,366*daySeconds(c)))throw Error('Process at most 366 days of elapsed time.');
 return seconds;
}
export function validateCalendar(c){
 if(![24,25].includes(c.hoursPerDay??24)||!integer(c.anchorWorld,-Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER)||!integer(c.anchorDay,0,ordinal(100000,12,28))||!integer(c.anchorSecond,0,daySeconds(c)-1)||!Array.isArray(c.weekdays)||c.weekdays.length!==7||c.weekdays.some(w=>typeof w!=='string'||!w.trim()||w.length>40))throw Error('Invalid calendar anchor or week labels.');
 if(c.legacyAnchor){const l=c.legacyAnchor;if(c.hoursPerDay!==25||!integer(l.cutoverWorld,-Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER)||l.cutoverWorld!==c.anchorWorld||!integer(l.anchorWorld,-Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER)||!integer(l.anchorDay,0,ordinal(100000,12,28))||!integer(l.anchorSecond,0,LEGACY_DAY-1))throw Error('Invalid legacy calendar cutover.');}
 return c;
}
export function calendarAt(world,c=DEFAULT_CALENDAR){
 validateCalendar(c);if(!Number.isSafeInteger(world))throw Error('World time must be whole seconds.');
 const legacy=c.legacyAnchor&&world<c.legacyAnchor.cutoverWorld;
 const anchor=legacy?c.legacyAnchor:c,length=legacy?LEGACY_DAY:daySeconds(c),elapsed=anchor.anchorDay*length+anchor.anchorSecond+world-anchor.anchorWorld;
 if(!Number.isSafeInteger(elapsed)||elapsed<0)throw Error('Date precedes the AS epoch; adjust the calendar anchor.');
 const absoluteDay=Math.floor(elapsed/length),second=elapsed%length,year=Math.floor(absoluteDay/YEAR_DAYS)+1,yearDay=absoluteDay%YEAR_DAYS;
 let index=0,day=yearDay;while(day>=MONTHS[index].days){day-=MONTHS[index++].days;}
 const m=MONTHS[index],ledgerYear=index>=10?year+'/'+(year+1):String(year);
 const hour=Math.floor(second/3600),minute=Math.floor(second%3600/60);
 return {year,month:index+1,day:day+1,absoluteDay,second,hour,minute,weekday:c.weekdays[yearDay%7],label:(day+1)+' '+m.name+', '+ledgerYear+' AS',ledger:ledgerYear+' • '+m.glyph+' • '+(day+1),clerk:'M-'+String(index+1).padStart(2,'0'),time:String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0')};
}
export function elapsedDayIds(before,after,c=DEFAULT_CALENDAR){
 const a=calendarAt(before,c),b=calendarAt(after,c);
 if(after<before)throw Error('Cannot process upkeep by rewinding time.');
 if(b.absoluteDay-a.absoluteDay>366)throw Error('Process at most 366 day boundaries at once.');
 return Array.from({length:b.absoluteDay-a.absoluteDay},(_,i)=>'AS-day:'+String(a.absoluteDay+i+1));
}
export function effectDue(rule,world,{rest=false}={}){
 return !!rule?.source&&((rule.kind==='time'&&Number.isSafeInteger(rule.end)&&world>=rule.end)||(rule.kind==='rest'&&rest===true));
}
export function dueClock(t,world){return Number.isSafeInteger(t?.dueWorld)&&world>=t.dueWorld&&t.value<t.max;}

// Rows of the merchant month, using the same year-reset weekday convention as calendarAt.
export function monthGrid(date){
 const first=ordinal(date.year,date.month,1)%YEAR_DAYS%7, count=MONTHS[date.month-1].days;
 const cells=Array.from({length:Math.ceil((first+count)/7)*7},(_,i)=>{
  const day=i-first+1;return day<1||day>count?{blank:true}:{day,today:day===date.day};
 });
 return cells;
}
