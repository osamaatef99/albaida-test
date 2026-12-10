(()=>{
  'use strict';
  const root=document.querySelector('#branch-route'); if(!root)return;
  const track=root.querySelector('.ar-track'),stage=root.querySelector('.ar-stage'),route=root.querySelector('#routeDone'),pin=root.querySelector('.ar-pin');
  const stops=[...root.querySelectorAll('.ar-stop')], cards=[...root.querySelectorAll('.ar-bcard')];
  const reduced=matchMedia('(max-height:620px),(prefers-reduced-motion:reduce)');
  const ease=x=>x*x*(3-2*x),clamp=x=>Math.max(0,Math.min(1,x));
  const len=route.getTotalLength();
  const stations=[{at:.06,leave:.29,path:.24},{at:.405,leave:.59,path:.545},{at:.71,leave:.94,path:.845}];
  function setStatus(){
    try {const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Riyadh',hour:'numeric',minute:'numeric',hour12:false}).formatToParts(new Date());
      const clock=Number(parts.find(p=>p.type==='hour').value)%24+Number(parts.find(p=>p.type==='minute').value)/60;
      cards.forEach(card=>{const el=card.querySelector('.route-status'),f=Number(el.dataset.openFrom),t=Number(el.dataset.openTo);const open=f<t?clock>=f&&clock<t:clock>=f||clock<t;el.textContent=open?el.dataset.openLabel:el.dataset.closedLabel;el.classList.toggle('off',!open);el.hidden=false;});
    } catch (_) {}
  }
  let g,queued=false,active=-1;
  root.classList.add('ar-ready');
  function point(f){const p=route.getPointAtLength(f*len),m=g.matrix;return{x:m.a*p.x+m.c*p.y+g.x,y:m.b*p.x+m.d*p.y+g.y};}
  function measure(){const m=route.getScreenCTM();if(!m)return;const sb=stage.getBoundingClientRect();
    g={matrix:m,x:m.e-sb.left,y:m.f-sb.top,total:Math.max(1,track.offsetHeight-stage.offsetHeight),pixels:len*Math.hypot(m.a,m.b)};
    stops.forEach((s,i)=>{const q=point(stations[i].path);s.style.transform=`translate(${q.x-7}px,${q.y-7}px)`;});update();
  }
  function update(){
    queued=false;if(!g)return;
    const y=track.getBoundingClientRect().top;
    const p=clamp(-y/g.total);stage.style.setProperty('--p',p.toFixed(4));
    if(reduced.matches){route.style.strokeDasharray='none';return;}
    let f=1,prevP=0,prevF=0,idx=-1,opacity=0;
    for(let i=0;i<stations.length;i++){
      const s=stations[i];
      if(p<s.at){f=prevF+(s.path-prevF)*ease(clamp((p-prevP)/(s.at-prevP)));break;}
      if(p<s.leave){f=s.path;idx=i;opacity=ease(clamp((p-s.at)/.045))*(i===2?1:ease(clamp((s.leave-p)/.038)));break;}
      prevP=s.leave;prevF=s.path;
    }
    if(p>=stations[2].leave){f=prevF+(1-prevF)*ease(clamp((p-prevP)/(1-prevP)));idx=2;opacity=1;}
    const q=point(f);pin.style.transform=`translate3d(${q.x-16}px,${q.y-38}px,0)`;
    route.style.strokeDasharray=`${g.pixels} ${g.pixels}`;route.style.strokeDashoffset=String(g.pixels*(1-f));
    if(active!==idx){cards.forEach((c,i)=>{c.hidden=i!==idx;c.inert=true;stops[i].classList.toggle('ar-active',i===idx);});active=idx;}
    if(idx>=0){let c=cards[idx];c.style.opacity=String(opacity);c.style.transform=`translateY(${(1-opacity)*12}px)`;c.inert=opacity<.98;stops[idx].querySelector('.ar-stop-name').style.opacity=String(opacity);}
  }
  addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(update)}},{passive:true});
  addEventListener('resize',measure);addEventListener('pageshow',()=>{setStatus();measure();});
  if(reduced.addEventListener)reduced.addEventListener('change',measure);
  root.addEventListener('focusin',setStatus);setStatus();document.fonts.ready.then(measure);measure();
})();
