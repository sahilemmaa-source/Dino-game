'use strict';
/* DinoAudio: the tap blip, the synthesised warm guitar loop (Karplus-Strong, fully offline) and vibration.
   It keeps the track number in the player's saved settings so every visit starts with the next tune. */
(()=>{
let P={trk:0},saveP=()=>{};
let AC,mg,mI=0,mOn=0,mN=0,mS=0,mT0=0,TR=null,kc={};
function au(){if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(AC&&AC.state==='suspended')AC.resume().catch(()=>{})}
function blip(f1,f2,d,v){if(!AC)return;try{const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime;o.type='square';o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+d)}catch(e){}}
const rnd32=s=>()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296;
const SCL=[[0,2,4,7,9],[0,3,5,7,10],[0,2,3,5,7,8,10],[0,2,4,5,7,9,11],[0,2,4,6,7,9,11],[0,2,4,5,7,9,10],[0,2,3,5,7,9,10],[0,2,3,5,7,8,11]],PRG=[[0,5,3,4],[0,3,4,3],[0,4,5,3],[5,3,0,4],[0,2,3,4],[0,3,0,4],[0,5,2,4],[3,4,0,0]],ARP=[[0,1,2,1,3,1,2,1],[0,2,1,2,0,2,3,2],[0,1,2,3,2,1,2,1],[0,2,3,2,1,2,0,1]];
const ORD=(()=>{const a=[...Array(100).keys()],r=rnd32(777);for(let i=99;i>0;i--){const j=(r()*(i+1))|0;[a[i],a[j]]=[a[j],a[i]]}return a})();
function mkTrack(i){const r=rnd32(i*7919+13),sc=SCL[(r()*8)|0];return{sc,n:sc.length,pg:PRG[(r()*8)|0],ap:ARP[(r()*4)|0],root:40+((r()*12)|0),e:30/(60+((r()*52)|0)),mel:.14+r()*.3,br:.32+r()*.33,dec:2.2+r()*1.6,pad:r()<.55,spb:r()<.3?6:8,r:rnd32(i*31+5),mi:5}}
function ks(m,dec,br){const R=22050,f=440*Math.pow(2,(m-69)/12),N=Math.max(2,Math.round(R/f)),len=Math.round(R*dec),b=AC.createBuffer(1,len,R),y=b.getChannelData(0);let s=(m*2654435761)>>>0,pk=1e-6;for(let i=0;i<N;i++){s=(Math.imul(s,1664525)+1013904223)>>>0;y[i]=s/2147483648-1}for(let i=1;i<N;i++){y[i]=br*y[i]+(1-br)*y[i-1];pk=Math.max(pk,Math.abs(y[i]))}const ro=Math.pow(.02,N/len);for(let i=N;i<len;i++)y[i]=.5*(y[i-N]+y[i-N+1])*ro;for(let i=0;i<len;i++)y[i]*=Math.min(1,(len-i)/3000)*.55/pk;return b}
function note(m,t,v,mel){const k=m+(mel?'m':'');let b=kc[k];if(!b)b=kc[k]=ks(m,mel?TR.dec*1.4:TR.dec,mel?Math.min(.9,TR.br+.12):TR.br);const s=AC.createBufferSource(),g=AC.createGain();s.buffer=b;g.gain.value=v;s.connect(g);g.connect(mg);s.start(t)}
function tone(T,d){const n=T.n;return T.root+12*Math.floor(d/n)+T.sc[((d%n)+n)%n]}
function nextTrack(){TR=mkTrack(ORD[(P.trk|0)%100]);P.trk=((P.trk|0)+1)%100;saveP();kc={};mS=0;mT0=mN}
function stepAt(t){const T=TR,j=mS%T.spb,d=T.pg[Math.floor(mS/T.spb)%4],n=T.n,ch=[d,d+2,d+4,d+n];
if(j===0)note(tone(T,d),t,.5);else if(j===T.spb/2)note(tone(T,d+4),t,.32);
note(tone(T,ch[T.ap[j%8]])+12,t,.2+.06*(j%2));
if(T.r()<T.mel&&j%2===0){T.mi=Math.max(0,Math.min(2*n,T.mi+((T.r()*5)|0)-2));note(T.root+24+tone({root:0,sc:T.sc,n},T.mi),t,.26,1)}
if(T.pad&&j===0){for(const c of [d,d+2,d+4]){const o=AC.createOscillator(),g=AC.createGain();o.type='triangle';o.frequency.value=440*Math.pow(2,(tone(T,c)-69)/12);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.05,t+.5);g.gain.linearRampToValueAtTime(0,t+T.e*T.spb*1.02);o.connect(g);g.connect(mg);o.start(t);o.stop(t+T.e*T.spb*1.05)}}}
function tick(){try{while(mN<AC.currentTime+.4){stepAt(mN);mN+=TR.e;mS++;if(mN-mT0>120)nextTrack()}}catch(e){}}
function music(on,fd){if(!AC)return;const t=AC.currentTime;
if(on&&!mOn){mOn=1;try{if(!mg){mg=AC.createGain();mg.gain.value=0;const dl=AC.createDelay(1),fb=AC.createGain(),wg=AC.createGain();dl.delayTime.value=.34;fb.gain.value=.3;wg.gain.value=.3;mg.connect(AC.destination);mg.connect(dl);dl.connect(fb);fb.connect(dl);dl.connect(wg);wg.connect(AC.destination)}mg.gain.cancelScheduledValues(t);mg.gain.setValueAtTime(mg.gain.value,t);mg.gain.linearRampToValueAtTime(.67,t+2.5);if(!mI){mN=t+.15;nextTrack();mI=setInterval(tick,100)}}catch(e){mOn=0}}
else if(!on&&mOn){mOn=0;const f=fd||.6;try{mg.gain.cancelScheduledValues(t);mg.gain.setValueAtTime(mg.gain.value,t);mg.gain.linearRampToValueAtTime(0,t+f)}catch(e){}setTimeout(()=>{if(!mOn&&mI){clearInterval(mI);mI=0}},f*1000+150)}}
const vib=p=>{try{const u=navigator.userActivation;if(navigator.vibrate&&(!u||u.hasBeenActive))navigator.vibrate(p)}catch(e){}};
window.DinoAudio={au,blip,music,vib,use(p,save){P=p;saveP=save},playing:()=>!!mOn};
})();
