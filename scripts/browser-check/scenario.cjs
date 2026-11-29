function candidateDays(today, calendar) {
  const holidays=new Set(calendar.holidays.map(item=>item.date));
  const days=[];
  const base=new Date(today+'T00:00:00Z');
  for(let offset=1;offset<=30;offset++){
    const day=new Date(base);day.setUTCDate(base.getUTCDate()+offset);
    const iso=day.toISOString().slice(0,10);
    if(day.getUTCDay()!==0 && day.getUTCDay()!==6 && !holidays.has(iso)
       && iso>=calendar.covered_from && iso<=calendar.covered_to)days.push(iso);
  }
  return days;
}
module.exports={candidateDays};
