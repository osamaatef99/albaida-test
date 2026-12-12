/* moved out of the page so the CSP can stay strict */
(()=>{
  const track=document.querySelector('#track'),stage=document.querySelector('#stage');
  const done=document.querySelector('#routeDone'), pin=document.querySelector('#pin');
  const stop=document.querySelector('#stop1'),card=document.querySelector('#bcard');
  const reduce=matchMedia('(max-height:570px),(prefers-reduced-motion:reduce)');
  const status=document.querySelector('#is-open');
  try {
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Riyadh',hour:'numeric',minute:'numeric',hour12:false}).formatToParts(new Date());
    const h=Number(parts.find(p=>p.type==='hour').value)%24+Number(parts.find(p=>p.type==='minute').value)/60;
    const open=h>=Number(status.dataset.openFrom)||h<Number(status.dataset.openTo);
    status.textContent=open?'مفتوح الآن':'مغلق الآن';status.classList.toggle('off',!open);status.hidden=false;
  } catch (_) {}
  const len=done.getTotalLength(),station=.55,arrival=.44,depart=.74;
  const clamp=x=>Math.max(0,Math.min(1,x)); const ease=x=>x*x*(3-2*x);
  let geom=null,queued=false;
  function point(f){const p=done.getPointAtLength(f*len), m=geom.matrix;return {x:m.a*p.x+m.c*p.y+geom.x,y:m.b*p.x+m.d*p.y+geom.y};}
  function measure(){const stageBox=stage.getBoundingClientRect(),m=done.getScreenCTM(); if(!m)return;
    geom={matrix:m,x:m.e-stageBox.left,y:m.f-stageBox.top, top:scrollY+track.getBoundingClientRect().top,total:Math.max(1,track.offsetHeight-stage.offsetHeight)};
    const loc=point(station);stop.style.transform=`translate(${loc.x-7}px,${loc.y-7}px)`;update();
  }
  function update(){queued=false;if(!geom)return;
    const p=clamp((scrollY-geom.top)/geom.total);stage.style.setProperty('--p',p.toFixed(4));
    if(reduce.matches){done.style.strokeDasharray='none';card.inert=false;card.style.opacity='1';card.style.transform='none';return;}
    const approach=x=>x+x*x-x*x*x;
    const f=p<arrival?station*approach(p/arrival):p<depart?station:station+(1-station)*(1-approach(1-(p-depart)/(1-depart)));
    const loc=point(f), settle=clamp(Math.abs(p-arrival)/.025), lift=(1-ease(settle))*3;
    pin.style.transform=`translate3d(${loc.x-16}px,${loc.y-38-lift}px,0)`;
    // Dash lengths on non-scaling strokes are measured in screen units.
    const pixels=len*Math.hypot(geom.matrix.a,geom.matrix.b);
    done.style.strokeDasharray=`${pixels} ${pixels}`;done.style.strokeDashoffset=String(pixels*(1-f));
    const a=ease(clamp((p-(arrival-.005))/.07));
    stop.querySelector('.stop-name').style.opacity=String(a);
    card.style.opacity=String(a);card.style.transform=`translateY(${(1-a)*12}px)`;
    card.inert=a<.98;
  }
  addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(update)}},{passive:true});
  addEventListener('resize',measure);addEventListener('pageshow',measure);reduce.addEventListener('change',measure);
  document.fonts.ready.then(measure);measure();
})();
