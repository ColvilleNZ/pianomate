// Every song parses, both hands fill every bar, and fingering stays playable.
const M=require('../src/music.js'),{SONGS,LESSONS,PATH}=require('../src/songs.js');
const all=[...SONGS,...LESSONS];let bad=0;const fail=m=>{bad++;console.log('FAIL',m)};
const ids=new Set(all.map(s=>s.id));PATH.forEach(p=>p.startsWith('s:')||ids.has(p)||fail('path '+p));
for(const s of all){let sc;try{sc=M.buildScore(s)}catch(e){fail(s.id+': '+e.message);continue}
 const last=sc.bars.length-1;
 sc.bars.forEach((b,i)=>{if(Math.abs(b.len-sc.full)>1e-6&&i!==0)fail(`${s.id} bar ${b.num} has ${b.len} of ${sc.full}`)});
 for(const H of['R','L']){const evs=sc[H];const n=evs.filter(e=>!e.rest);
  if(evs.length&&Math.max(...evs.map(e=>e.bar))!==last)fail(s.id+' '+H+' bar count');
  n.forEach(e=>{const f=e.notes.map(x=>x.finger);if(f.some(x=>!(x>=1&&x<=5)))fail(s.id+' finger '+f);
   for(let i=1;i<f.length;i++)if(H==='R'?f[i]<=f[i-1]:f[i]>=f[i-1])fail(`${s.id} ${H} chord fingers ${f}`);
   if(e.tieOut){const nx=evs[evs.indexOf(e)+1];if(!nx||nx.notes.map(x=>x.midi).join()!==e.notes.map(x=>x.midi).join())fail(s.id+' tie')}
   const lo=e.notes[0].midi,hi=e.notes.at(-1).midi;if(lo<36||hi>86)fail(s.id+' range '+lo+' '+hi)});}
 sc.steps.forEach(st=>{const m=st.notes.map(n=>n.midi);if(new Set(m).size!==m.length)fail(`${s.id} bar ${sc.bars[st.bar].num} both hands on one key`);
  const r=st.notes.filter(n=>n.hand==='R').map(n=>n.midi),l=st.notes.filter(n=>n.hand==='L').map(n=>n.midi);if(r.length&&l.length&&Math.min(...r)<Math.max(...l))fail(`${s.id} bar ${sc.bars[st.bar].num} hands cross`)});
 if(process.argv[2]===s.id||process.argv[2]==='all')for(const H of['R','L'])console.log(s.id,H,sc[H].filter(e=>!e.rest&&!e.tieIn).map(e=>e.notes.map(n=>M.noteName(n,'abc',1)+':'+n.finger).join('+')).join(' '));
}
console.log(all.length,'pieces,',bad,'problems');process.exit(bad?1:0);
