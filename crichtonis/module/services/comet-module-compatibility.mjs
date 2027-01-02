// Optional integration only. No core patches, socket RPCs, permissions delegation or time writes.
import {MONTHS} from './comet-calendar-contract.mjs';
export const REBORN='foundryvtt-simple-calendar-reborn';
export function moduleStatus(modules,id){
 const m=modules?.get?.(id);
 return {id,installed:!!m,active:!!m?.active,version:m?.version??null};
}
export function compareCalendar(api,date,config){
 if(!api)return {state:'unavailable',issues:['Calendar API not ready or unavailable.']};
 try{
  const time=api.getTimeConfiguration(),months=api.getAllMonths(),week=api.getAllWeekdays(),now=api.currentDateTime();
  const issues=[];
  const leap=api.getLeapYearConfiguration?.();if(leap&&leap.rule!=='none')issues.push('Disable leap years for the merchant calendar.');
  const weekday=api.getCurrentWeekday?.();if(weekday&&weekday.name!==date.weekday)issues.push('Current weekday differs; reset at Wun-Struk.');
  const clock=api.clockStatus?.();if(clock?.started&&!clock?.paused)issues.push('Pause the independent real-time clock before Comet passage.');
  if(time?.hoursInDay!==config.hoursPerDay||time?.minutesInHour!==60||time?.secondsInMinute!==60)issues.push('Day length or time units differ.');
  if(!Array.isArray(months)||months.length!==12||MONTHS.some((m,i)=>months[i]?.name!==m.name||months[i]?.numberOfDays!==m.days||months[i]?.numberOfLeapYearDays!==m.days||months[i]?.intercalary))issues.push('Tally names or day counts differ.');
  if(!Array.isArray(week)||week.length!==7||config.weekdays.some((w,i)=>week[i]?.name!==w))issues.push('Weekday labels differ.');
  if(!now||now.year!==date.year||now.month!==date.month-1||now.day!==date.day-1||now.hour!==date.hour||now.minute!==date.minute)issues.push('Current date/time differs; align date and shared world time.');
  return {state:issues.length?'mismatch':'matched',issues};
 }catch(err){return {state:'unavailable',issues:['Could not read the installed calendar API.']};}
}
export function compatibilityStatus(date,config,modules=globalThis.game?.modules,api=undefined){
 return {socketlib:moduleStatus(modules,'socketlib'),libWrapper:moduleStatus(modules,'lib-wrapper'),diceSoNice:moduleStatus(modules,'dice-so-nice'),calendar:{state:'native',issues:[]},canOpen:false};
}
// Historical API kept as harmless compatibility export; the native calendar never opens another calendar.
export function openExternalCalendar(){return false;}
