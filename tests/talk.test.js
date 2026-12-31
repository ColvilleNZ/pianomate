// People talking while the piano plays: real recorded voices mixed over real recorded notes.
// usage: node talk.test.js <piano notes folder> <voices folder of 44.1k mono f32 files> [voice names, comma separated] [levels in dB, comma separated] [-v]
const fs=require('fs'),path=require('path'),M=require('../src/music.js'),{SONGS,LESSONS}=require('../src/songs.js'),{PianoEar}=require(process.env.EAR||'../src/listen.js');
const [,,dir,vdir,names,levels]=process.argv,SR=44100,V=process.argv.includes('-v'),rd=f=>{const b=fs.readFileSync(f);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
const S={};for(const f of fs.readdirSync(dir))S[parseInt(f)]=rd(path.join(dir,f));const keys=Object.keys(S).map(Number);let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const voices=names.split(',').map(n=>rd(path.join(vdir,n+'.f32')));
const rms=x=>{let a=0,n=0;for(let i=0;i+2048<x.length;i+=2048){let e=0;for(let j=0;j<2048;j++)e+=x[i+j]**2;if(e/2048>1e-6){a+=e/2048;n++}}return Math.sqrt(a/(n||1))};
function mix(out,m,t,d,g){const k=keys.reduce((a,b)=>Math.abs(b-m)<Math.abs(a-m)?b:a),r=2**((m-k)/12),s=S[k],a=Math.round(t*SR),n=Math.min(out.length-a,Math.round((d+.12)*SR));for(let i=0;i<n;i++){const x=i*r,j=x|0;if(j+1>=s.length)break;const rel=i>d*SR?Math.exp(-(i-d*SR)/(.05*SR)):1;out[a+i]+=(s[j]+(s[j+1]-s[j])*(x-j))*g*rel}}
function room(x){const y=Float32Array.from(x);for(const[d,g]of[[1103,.3],[1777,.24],[2903,.18],[4799,.12]])for(let i=d;i<x.length;i++)y[i]+=x[i-d]*g;return y}
function talk(len,n){const o=new Float32Array(len);for(let k=0;k<n;k++){const v=voices[k%voices.length],s=Math.floor(rnd()*v.length);for(let i=0;i<len;i++)o[i]+=v[(s+i)%v.length]}return o}
function ears(x,played,step){const ear=new PianoEar(SR),heard=[];ear.onNote=e=>heard.push({...e,at:ear.n/SR,exp:ear.expected.includes(e.midi)});
 for(let i=0;i<x.length;i+=512){const now=i/SR-.09,near=played.filter(p=>Math.abs(p.t-now)<.12),k=played.find(p=>p.t>now-.06);ear.setExpected([...new Set((near.length?near:k?[k]:[]).flatMap(p=>p.exp))]);ear.push(x.subarray(i,i+512))}return heard}
const ids=(process.env.SONGS||'mary,ode,twinkle,jingle,saints,birthday,grace,minuet,elise').split(','),pool=[...LESSONS,...SONGS].filter(s=>ids.includes(s.id));
for(const lv of levels.split(',')){const db=parseFloat(lv),n=lv.endsWith('x')?4:1;let ok=0,miss=0,early=0,wrong=0,wok=0,wn=0,secs=0;const lat=[],log=[];
 for(const s of pool){const sc=M.buildScore(s),spb=60/s.bpm/.8,len=Math.ceil((Math.min(sc.len*spb,40)+1.5)*SR);let x=new Float32Array(len);const played=[];
  sc.steps.forEach(st=>{const t=.6+st.t*spb;if(t>len/SR-1)return;const m=[];st.notes.forEach((q,i)=>{let k=q.midi;if(i===st.notes.length-1&&rnd()<.1)k+=rnd()<.5?1:2;m.push(k);mix(x,k,t,q.sound*spb*.95,.75+rnd()*.5)});played.push({t,m:[...new Set(m)],exp:st.notes.map(q=>q.midi)})});
  if(isFinite(db)){const v=talk(len,n),g=rms(x)/rms(v)*10**(db/20);for(let i=0;i<len;i++)x[i]+=v[i]*g}x=room(x);for(let i=0;i<len;i++)x[i]+=(rnd()-.5)*.002;
  const heard=ears(x,played);secs+=len/SR;
  for(const p of played)for(const m of p.m){const h=heard.find(h=>!h.used&&h.midi===m&&Math.abs(h.t-p.t)<.12),bad=!p.exp.includes(m);if(bad)wn++;if(h){h.used=1;ok++;if(bad)wok++;lat.push(h.at-p.t)}else{miss++;log.push(s.id+' '+p.t.toFixed(2)+':'+m)}}
  heard.filter(h=>!h.used&&!played.some(p=>p.m.includes(h.midi)&&Math.abs(h.t-p.t)<.2)).forEach(h=>{h.exp?early++:wrong++;if(V)log.push('+'+h.midi+(h.exp?'e':'')+'@'+h.t.toFixed(2))})}
 lat.sort((a,b)=>a-b);
 /* talking on its own, with the app waiting for a note */
 let q1=0,q2=0;const L=SR*30;for(const e of[[64],[48,67],[72]]){const v=talk(L,n),g=.06/rms(v)*10**((isFinite(db)?db:-90)/20);for(let i=0;i<L;i++)v[i]*=g;const ear=new PianoEar(SR);ear.setExpected(e);ear.onNote=h=>e.includes(h.midi)?q1++:q2++;for(let i=0;i<L;i+=512)ear.push(v.subarray(i,i+512))}
 console.log(`${names} ${isFinite(db)?db+' dB'+(n>1?' four people':''):'no talking'}: heard ${(100*ok/(ok+miss)).toFixed(1)}% of ${ok+miss} (wrong keys caught ${wok}/${wn}), made up a minute: wrong ${(wrong/secs*60).toFixed(1)}, right ${(early/secs*60).toFixed(1)}. Just talking: wrong ${(q2/1.5).toFixed(1)}, right ${(q1/1.5).toFixed(1)}. Delay ${lat[lat.length>>1]*1000|0} ms (95% ${lat[lat.length*.95|0]*1000|0})`);if(V)console.log(log.join(' '))}
