// Plays the songs with real recorded piano notes and checks what the ear reports.
// usage: node ear.test.js <folder of 44.1k mono f32 files named by midi number> [song] [-v]
const fs=require('fs'),path=require('path'),M=require('../src/music.js'),{SONGS,LESSONS}=require('../src/songs.js'),{PianoEar}=require('../src/listen.js');
const dir=process.argv[2],SR=44100,only=process.argv[3]&&process.argv[3][0]!=='-'?process.argv[3]:null,verbose=process.argv.includes('-v'),condNo=(process.argv.find(a=>/^-c\d$/.test(a))||'').slice(2);
// -c0 to -c9 runs one condition only, so they can run side by side
const S={};for(const f of fs.readdirSync(dir)){const b=fs.readFileSync(path.join(dir,f));S[parseInt(f)]=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))}
const keys=Object.keys(S).map(Number);let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
function mix(out,m,t,d,g){const k=keys.reduce((a,b)=>Math.abs(b-m)<Math.abs(a-m)?b:a),r=2**((m-k)/12),s=S[k],a=Math.round(t*SR),n=Math.min(out.length-a,Math.round((d+.12)*SR));
 for(let i=0;i<n;i++){const x=i*r,j=x|0;if(j+1>=s.length)break;const rel=i>d*SR?Math.exp(-(i-d*SR)/(.05*SR)):1;out[a+i]+=(s[j]+(s[j+1]-s[j])*(x-j))*g*rel}}
function room(x){const y=Float32Array.from(x);for(const [d,g] of [[1103,.3],[1777,.24],[2903,.18],[4799,.12]])for(let i=d;i<x.length;i++)y[i]+=x[i-d]*g;return y}
function run(sc,{noise=0,rev=false,shift=null,speed=1,gain=1,omit=0,flat=0,tell=1,hold=.95}={}){
 const spb=60/sc.song.bpm/speed,len=Math.ceil((sc.len*spb+2)*SR);let x=new Float32Array(len);const played=[],omitted=[];
 sc.steps.forEach(st=>{const j=[];const drop=omit&&st.notes.length>1&&rnd()<omit?Math.floor(rnd()*st.notes.length):-1;st.notes.forEach((n,ni)=>{if(ni===drop){omitted.push({t:.6+st.t*spb,m:n.midi});return}let m=n.midi;if(shift&&n===st.notes[st.notes.length-1]&&rnd()<.15)m+=rnd()<.5?shift:-shift;const t=.6+st.t*spb+rnd()*.012;j.push(m);mix(x,m+flat/100,t,n.sound*spb*hold,gain*(.75+rnd()*.5))});played.push({t:.6+st.t*spb,m:[...new Set(j)],exp:st.notes.map(n=>n.midi)})});
 if(rev)x=room(x);if(noise)for(let i=0;i<len;i++)x[i]+=(rnd()-.5)*2*noise;
 const ear=new PianoEar(SR,{cents:tell?flat:0}),heard=[];ear.onNote=e=>heard.push({...e,at:ear.n/SR});
 for(let i=0;i<len;i+=512){const now=i/SR-.09;let k=played.findIndex(p=>p.t>now-.06);const near=played.filter(p=>Math.abs(p.t-now)<.12);const e=(near.length?near:played[k]?[played[k]]:[]).flatMap(p=>p.exp);ear.setExpected([...new Set(e)]);ear.push(x.subarray(i,i+512))}
 let ok=0,miss=0,extra=0;const lat=[],off=[],misses=[],extras=[];
 for(const p of played)for(const m of p.m){const h=heard.find(h=>!h.used&&h.midi===m&&Math.abs(h.t-p.t)<.12);if(h){h.used=1;ok++;lat.push(h.at-p.t);off.push(h.t-p.t)}else{miss++;misses.push(p.t.toFixed(2)+':'+m)}}
 heard.filter(h=>!h.used).forEach(h=>{if(played.some(p=>p.m.includes(h.midi)&&Math.abs(h.t-p.t)<.2))return;extra++;extras.push(h.t.toFixed(2)+':'+h.midi)});
 const fake=omitted.filter(o=>heard.some(h=>h.midi===o.m&&Math.abs(h.t-o.t)<.12)).length;
 return{fake,om:omitted.length,ok,miss,extra,lat,off,misses,extras}}
const conds={clean:{},'echoey room, noise':{noise:.004,rev:true},'quiet':{gain:.25,noise:.001},'60% speed':{speed:.6,noise:.002,rev:true},'15% wrong notes, semitone':{shift:1,noise:.002},'15% wrong notes, tone':{shift:2,noise:.002},'notes left out of chords':{omit:.35,noise:.002},'short notes, lifted early':{hold:.6,noise:.002},'piano 40 cents flat':{flat:-40,noise:.002,rev:true},'piano 30 cents flat, app not told':{flat:-30,tell:0,noise:.002,rev:true}};
let worst=1;
for(const[name,c]of Object.entries(conds).filter((_,i)=>condNo===''||+condNo===i)){let T={ok:0,miss:0,extra:0,fake:0,om:0},lat=[],off=[],rows=[];
 for(const s of [...LESSONS,...SONGS].filter(s=>!only||s.id===only)){const sc=M.buildScore(s),r=run(sc,c);T.ok+=r.ok;T.miss+=r.miss;T.extra+=r.extra;T.fake+=r.fake;T.om+=r.om;lat.push(...r.lat);off.push(...r.off);rows.push([s.id,(100*r.ok/(r.ok+r.miss)).toFixed(1),'extra',r.extra,verbose?'miss '+r.misses.join(' ')+' | extra '+r.extras.join(' '):''].join(' '))}
 const q=(a,p)=>a.sort((x,y)=>x-y)[Math.floor(a.length*p)]*1000|0;const rc=T.ok/(T.ok+T.miss);worst=Math.min(worst,rc);
 if(T.om)console.log(`${name}: of ${T.om} notes left out, wrongly credited ${T.fake}`);
 console.log(`${name}: heard ${(100*rc).toFixed(1)}% of ${T.ok+T.miss}, false notes ${(100*T.extra/(T.ok+T.miss)).toFixed(1)}%, reported after ${q(lat,.5)} ms (95% ${q(lat,.95)}), timing error median ${q(off,.5)} ms, spread ${q(off,.05)}..${q(off,.95)}`);
 if(only||name==='clean'||verbose)console.log('   '+rows.join('\n   '))}
// things that are not a piano
for(const[n,g]of Object.entries({knocks:i=>i%22050<900?(rnd()-.5)*Math.exp(-(i%22050)/200):0,hiss:i=>(rnd()-.5)*.1*(i%30000<8000?1:0),claps:i=>i%30000<3000?(rnd()-.5)*Math.exp(-(i%30000)/600):0})){
 const e=new PianoEar(SR);let c=0;e.onNote=()=>c++;e.setExpected([60]);const x=Float32Array.from({length:SR*10},(_,i)=>g(i));e.push(x);console.log('not a piano,',n+':',c,'false notes in 10 s')}
process.exit(worst<.9?1:0);
