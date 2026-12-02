/* stage-trial｜田間操作、頭目戰與打工。 */
const StageMini=(()=>{
 const cfg=globalThis.StageData, rules=cfg.rules;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 const sequence=()=>shuffle(Array.from({length:9},(_,i)=>i));
 const bottomUpSequence=()=>{
  const pick=a=>shuffle(a),base=[...pick([6,7,8]).slice(0,2),...pick([3,4,5]).slice(0,2),...pick([0,1,2]).slice(0,2)];
  return [...base,...pick([0,1,2,3,4,5,6,7,8]).filter(x=>!base.includes(x))];
 };
 let g=null, frame=0, held=false,lastCell=-1,done=null, host=null, state={step:'arc',daily:{}}, miniTimer=0, jobCache={};
 const T={targets:rules.jobTargets,decoys:rules.jobDecoys};
 // 以下為舊打工模組的局部相容介面，不讀寫逐日存檔
 const D={job:{seconds:rules.seconds,penalty:rules.jobPenalty,maximum:rules.jobMax},jobs:[
 {id:'M-1',name:'鋤草',hint:'往上滑拔草，避開瓜苗。'},
 ...[[7,'蔬果箱打包','記住訂單和數量。',3],[8,'幫鄰田巡田','記住有病斑的位置。',4],[10,'數瓜入庫','看清楚瓜籃的數量。',4],[11,'蔬果箱裝箱拼圖','旋轉貨品並放入箱格。',1]].map(([n,name,hint,questions])=>({id:'M-'+n,name,hint,questions}))]};
 const marketItems=['小黃瓜','櫛瓜','甜椒','番茄','洋香瓜','南瓜'];
 const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const head=(a,b)=>'<small>'+escapeHTML(a)+'</small><h2>'+escapeHTML(b)+'</h2>';
 const note=(s,t='')=>'<p>'+escapeHTML(t?t+'：'+s:s)+'</p>';
 const action=(s,id)=>'<button data-act="'+escapeHTML(id)+'">'+escapeHTML(s)+'</button>';
 const dice=tag=>{if(!(tag in jobCache))jobCache[tag]=Math.random();return jobCache[tag]};
 const persist=()=>{};
 const cultivar=()=>({id:''});
 const arcGoal=x=>x.goal;
 const rev={duration:rules.seconds};
function arcTarget(g){
  return g.sequence[(g.stage+g.variant)%9];
}
function arcTime(g){return Math.max(0,(Date.now()-g.start)/1000);}
function oscillate(g,time){
  return .5+.34*Math.sin(time*(1.65+(g.variant%4)*.18)+g.variant);
}
function waterTarget(g,t){
  return g.mode==='depth'?.53+.19*Math.sin(t*1.15+g.variant):.32+.14*(g.context.value??1)+.05*Math.sin(t+g.variant);
}
function targetWidth(g){return g.green;}
function bossX(g,t){
  const type=Number(g.context.id?.slice(-1))||0;
  return .5+(type===0?.32*Math.sin(t*2.4):type===1?.19*Math.sin(t*.8):.3*Math.sin(t*1.5));
}
function flyFrame(g,t,dt){
  const bx=bossX(g,t),type=Number(g.context.id.slice(-1));
  if(t>=g.nextShot){g.shots.push([g.player[0],g.player[1]-.05]);g.nextShot=t+.22;}
  if(t>=g.nextHazard){
    const aim=(g.player[0]-bx)*.29;
    for(const dx of (type===0?[aim]:type===1?[-.12,.12]:[-.19,aim,.19]))g.hazards.push([bx,.22,dx]);
    g.nextHazard=t+(type===0?.52:type===1?.74:.95);
  }
  for(const s of g.shots){s[1]-=dt*.94;if(s[1]<.24&&s[1]>.09&&Math.abs(s[0]-bx)<.105){g.hit++;s[1]=-1;}}
  g.shots=g.shots.filter(s=>s[1]>0);
  for(const b of g.hazards){b[0]+=b[2]*dt;b[1]+=dt*.47;if(Math.hypot(b[0]-g.player[0],b[1]-g.player[1])<.06){g.miss++;b[1]=2;}}
  g.hazards=g.hazards.filter(b=>b[1]<1.05);
}
function cellFor(x,y){return clamp(Math.floor(y/105),0,2)*3+clamp(Math.floor(x/120),0,2);}
function baseCellText(g,i,t){
  const done=g.marks.includes(i),goal=arcGoal(g),pos=g.sequence.indexOf(i),right=arcTarget(g);
  switch(g.mode){
    case 'paint':return done?'已撒':'畦土';
    case 'avoid':return done?'剪好了':pos<Math.min(goal,5)?g.label:(pos%2?'留果枝':'主蔓');
    case 'memory':return g.marks.includes(i)?'完成':t<rules.memoryShow?(pos<4?'記 '+(pos+1):(g.kind==='prune'?'側芽':g.label)):g.label+' '+(i+1);
    case 'order':case 'trail':return done?'完成':pos<goal?(g.mode==='order'?'順序 '+(pos+1):(pos===g.stage?'◎ ':'○ ')+(pos+1)):'·';
    case 'find':return i===right?g.label:({select:'端正幼果',poll:'未開花苞',tie:'已固定',water:'正常水滴',seal:'壓好的膜',mildew:'健康葉',prune:'主蔓'})[g.kind]||'正常';
    case 'node':return i===g.sequence[0]?'第 25 節':'第 '+(16+pos)+' 節';
    case 'pipes':return i>=3&&i<6?((g.values[i-3]+g.sequence[i])%4===0?'━':'┃┏┓'[((g.values[i-3]+g.sequence[i])%4)-1]):i===0?'入口 ↘':i===8?'↘ 出口':'田埂';
    case 'portion':return i===0?'半勺':i===1?'整勺':i>=3&&i<=5?g.values[i-3]+'／'+(i-1)+' 份':'';
    case 'swap':return i<6?(g.marks.includes(i%3)?'已交換':i<3?'表土 '+(i+1):'底土 '+(i-2)):'';
    case 'clean':return i===8?'開水閘':g.marks.includes(i)?'已清':g.sequence.filter(k=>k!==8).slice(0,3).includes(i)?'殘株':'瓜苗';
    case 'ridge':return [0,2].includes(i)?'堆畦 '+g.values[i===0?0:1]+'/2':i===4?'挖通溝槽':'畦溝';
    case 'calendar':return i>=3&&i<6?dateAt(state.days+harvestOptions()[i-3]).slice(5):'';
    case 'guess':return i>=3&&i<6?guessOptions(g)[i-3]+' kg':'';
    case 'guard':return i===right?'害蟲':i===(right+4)%9?'天敵':i===4?'洋香瓜':'';
    default:return '';
  }
}
function drawFieldIcon(c,g,word,x,y){
  c.save();c.translate(x,y);c.lineWidth=2.7;c.lineCap='round';c.strokeStyle='#3D9257';c.fillStyle='#A8D175';
  const line=(...p)=>{c.beginPath();c.moveTo(p[0],p[1]);for(let k=2;k<p.length;k+=2)c.lineTo(p[k],p[k+1]);c.stroke();};
  const oval=(x,y,rx,ry,angle=0)=>{c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);c.fill();c.stroke();};
  if(g.kind==='prune'||g.kind==='mildew'||g.kind==='weed'||g.kind==='top'||g.kind==='tie'){
    line(-8,17,0,-15);if(!/完成|剪好了/.test(word)){line(-4,6,8,-2);oval(12,-5,12,5,-.5);}
    if(/主蔓|留果/.test(word)){oval(-9,-3,8,4,.5);if(word==='留果枝'){c.fillStyle='#D96E68';oval(10,5,5,6);}}
    if(word.includes('病斑')){c.fillStyle='#FFF4CC';oval(10,-6,3,2);oval(16,-8,2,1);}
  }else if(g.kind==='select'){
    c.fillStyle='#A8D175';oval(0,2,14,18);line(0,-15,3,-21,9,-22);
    if(word==='擦傷幼果'){c.strokeStyle='#D96E68';line(-9,4,-2,1,2,4,8,0);}
  }else if(['paint','clean','swap','ridge','portion','memory','find'].includes(g.mode)){
    c.fillStyle=word.includes('已')?'#A8D175':'#A8D175';oval(0,5,24,9);c.strokeStyle='#D96E68';line(-14,5,13,3);
    if(g.mode==='paint'&&word==='已撒'){c.fillStyle='#FFF4CC';for(let k=0;k<9;k++)c.fillRect(-16+k*4,1+(k%3)*3,3,2);}
    if(g.mode==='clean'&&!word.includes('清')){c.strokeStyle=word==='殘株'?'#D96E68':'#3D9257';line(-7,1,-3,-10,7,-14);}
  }
  c.restore();
}
function drawArc(g,t){
  const canvas=document.getElementById('farmCanvas');if(!canvas)return;
  const c=canvas.getContext('2d'),w=360,h=320;
  c.fillStyle='#DDECB3';c.fillRect(0,0,w,h);
  function label(msg,x,y,size=18,col='#1A1A1A'){c.fillStyle=col;c.font='bold '+size+'px "Zhirisheng Pixel", sans-serif';c.textAlign='center';c.fillText(msg,x,y);}
  function dot(x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();}
  if(g.mode==='guard'){
    label('瓜',180,169,31);for(let i=0;i<4;i++){const [x,y]=guardPosition(i,t);const ally=(i+g.stage)%4===0;dot(x*w,y*h,23,ally?'#A8D175':'#D96E68');label(ally?'天敵':'害蟲',x*w,y*h+5,14);}
    return;
  }
  if(g.mode==='plane'){
    c.fillStyle='#1A1A1A';c.fillRect(0,0,w,h);
    for(let i=0;i<17;i++)dot((i*83)%w,(i*67+t*28)%h,2,'#A8D175');
    const x=bossX(g,t)*w;label(g.title,x,30,16,'#FFF4CC');label(['薊','蚜','粉'][Number(g.context.id.slice(-1))],x,69,40,'#FAC93C');
    for(let i=0;i<6;i++){const side=i%2?1:-1;c.beginPath();c.moveTo(x+side*12,49+Math.floor(i/2)*6);c.lineTo(x+side*(24+4*Math.sin(t*7)),40+Math.floor(i/2)*11);c.strokeStyle='#F5F2A3';c.lineWidth=3;c.stroke();}
    for(const [x,y] of g.shots)dot(x*w,y*h,4,'#F5F2A3');
    for(const [x,y] of g.hazards){dot(x*w,y*h,8,'#D96E68');if(g.context.id==='pest1')label('蚜',x*w,y*h+5,12,'#1A1A1A');if(g.context.id==='pest2'){dot(x*w-5,y*h-4,3,'#fff');dot(x*w+5,y*h-4,3,'#fff');}}
    const [px,py]=g.player;label('✈',px*w,py*h+8,35,'#fff');return;
  }
  if(['balance','net','depth','timing'].includes(g.mode)){
    const timing=g.mode==='timing',target=timing?.5:waterTarget(g,t),width=timing?rules.timingWidth:targetWidth(g);
    if(g.mode==='depth'){
      c.fillStyle='#D96E68';c.fillRect(0,51,360,79);c.strokeStyle='#3D9257';c.lineWidth=9;c.beginPath();
      for(let x=0;x<=360;x+=5){const y=51+78*waterTarget(g,t+(x-180)/135);if(x===0)c.moveTo(x,y);else c.lineTo(x,y);}c.stroke();
      c.fillStyle='#3D9257';c.fillRect(176,25,8,26+78*g.knob);label('耕刀',143,40,13);
    }
    if(g.kind==='poll'){for(let i=0;i<5;i++){const a=i*2*Math.PI/5,r=10+(1-Math.abs(oscillate(g,t)-.5)*2)*18;dot(180+r*Math.cos(a),76+r*Math.sin(a),14,'#FAC93C');}dot(180,76,10,'#D96E68');}
    if(g.kind==='net'){
      c.save();c.beginPath();c.ellipse(180,77,44,51,0,0,7);c.clip();c.fillStyle='#A8D175';c.fillRect(120,20,120,115);
      c.strokeStyle='#DDECB3';c.lineWidth=2;
      for(let i=0;i<2+Math.floor(g.goodTime*2);i++){c.beginPath();c.moveTo(128+i*7,22);c.bezierCurveTo(200-i,83,130+i*4,88,150+i*8,133);c.stroke();}
      c.restore();
    }else if(g.kind!=='poll'&&g.mode!=='depth')label(timing?(Math.abs(oscillate(g,t)-.5)<width?'現在！':g.label):g.label,180,90,29);
    c.fillStyle='#FFF4CC';c.fillRect(20,147,320,36);c.fillStyle='#3BB254';c.fillRect(20+320*(target-width),147,640*width,36);
    dot(20+320*(timing?oscillate(g,t):g.knob),165,10,'#D96E68');
    label(timing?'點一下抓時機':g.mode==='depth'?'按住下降　放開上升':'− 減少　　　　　增加 ＋',180,259);
    if(g.kind==='feed'&&timing)label('已完成 '+g.attempts+'/'+rules.pourAttempts,180,295,16,'#3D9257');
    return;
  }
  for(let i=0;i<9;i++){
    const x=i%3*120,y=Math.floor(i/3)*105,word=cellText(g,i,t);
    const active=g.mode==='trail'&&!g.marks.includes(i)&&g.sequence.indexOf(i)===g.stage;
    c.fillStyle=g.marks.includes(i)?'#A8D175':(i===g.selected||active)?'#FAC93C':'#FFF4CC';c.fillRect(x+3,y+3,114,99);
    if(active){
      c.strokeStyle='#3D9257';c.lineWidth=3;c.strokeRect(x+4.5,y+4.5,111,96);
      dot(x+60,y+32,12,'#3BB254');label('↑',x+60,y+38,16,'#FFFFFF');
    }
    if(word){if(!active)drawFieldIcon(c,g,word,x+60,y+34);label(word,x+60,y+76,word.length>6?14:19);}
  }
}

function legacyPlayCell(g,i){
  const pos=g.sequence.indexOf(i),goal=arcGoal(g),t=arcTime(g);
  function mark(){if(g.marks.includes(i))return;g.marks.push(i);g.hit++;g.stage++;}
  switch(g.mode){
    case 'paint':if(g.marks.includes(i))g.miss++;else mark();break;
    case 'avoid':if(pos<Math.min(goal,5))mark();else g.miss++;break;
    case 'memory':if(t<rules.memoryShow)return;
    case 'order':case 'trail':if(pos===g.stage)mark();else if(!g.marks.includes(i))g.miss++;break;
    case 'find':case 'guard':if(i===arcTarget(g)){g.hit++;g.stage++;}else g.miss++;break;
    case 'node':if(pos===0)g.hit++;else g.miss++;break;
    case 'timing':if(t-(g.lastTap??-1)<rules.timingGap)return;g.lastTap=t;g.attempts++;if(Math.abs(oscillate(g,t)-.5)<rules.timingWidth)g.hit++;else g.miss++;break;
    case 'net':case 'balance':g.knob=clamp(g.knob+(i%3===0?-.065:.065),0,1);break;
    case 'pipes':if(i<3||i>5)return;g.values[i-3]++;g.hit=g.values.filter((v,j)=>(v+g.sequence[j+3])%4===0).length;break;
    case 'portion':if(i<2)g.power=i+1;else if(i>=3&&i<=5){const j=i-3;g.values[j]+=g.power;if(g.values[j]>i-1){g.values[j]=0;g.miss++;}g.hit=g.values.filter((v,j)=>v===j+2).length;}break;
    case 'swap':if(i>=6)return;if(i<3){g.selected=i;return;}if(g.selected===i-3&&!g.marks.includes(i-3)){g.marks.push(i-3);g.hit++;}else g.miss++;g.selected=null;break;
    case 'clean':if(i===8&&g.hit===3)g.hit++;else if(g.sequence.filter(k=>k!==8).slice(0,3).includes(i))mark();else g.miss++;break;
    case 'ridge':if(i===0||i===2){const j=i===0?0:1;if(g.values[j]<2){g.values[j]++;g.hit++;}}else if(i===4&&g.hit===4)g.hit++;else g.miss++;break;
    case 'calendar':case 'guess':if(i<3||i>5)return;g.choice=i-3;g.hit=Number(g.mode==='calendar'?g.choice===1:g.choice===g.sequence[0]%3);finishArc();return;
  }
}

function marketRound(m){
  const j=D.jobs.find(j=>j.id===m.kind),r=m.index;
  const rand=(tag,n)=>Math.floor(dice(m.kind+'／'+r+'／'+tag)*n);
  m.started=Date.now();m.revealed=false;m.picks=[];m.counts=[0,0];m.cells=[];m.rotation=0;
  m.order=Array.from({length:9},(_,i)=>i).sort((a,b)=>dice(m.kind+r+'格'+a)-dice(m.kind+r+'格'+b));
  m.labels=[...marketItems].sort((a,b)=>dice(m.kind+r+a)-dice(m.kind+r+b));
  m.delay=0;
  if(m.kind==='M-7'){m.delay=2000;m.quantities=[1+rand('甲',2+r),1+rand('乙',2+r)];}
  if(m.kind==='M-8'){m.delay=2000;m.targets=m.order.slice(0,2+r);}
  if(m.kind==='M-10'){
    const correct=3+rand('瓜',5+r);
    m.labels=[correct,correct+1,correct+3,Math.max(0,correct-1)].sort((a,b)=>dice(r+'選'+a)-dice(r+'選'+b));
    m.answer=m.labels.indexOf(correct);m.prompt='籃子裡有幾顆瓜？';
    m.delay=3000;m.count=correct;
  }
  globalThis.StageSfx?.countdown(Infinity);
  m.limit=m.delay+Math.round(m.duration/j.questions);
}
function marketView(m){
  const j=D.jobs.find(j=>j.id===m.kind),hidden=Date.now()-m.started<m.delay;
  let h=head('鄰田打工・'+(m.index+1)+'／'+j.questions,j.name)+note(j.hint);
  if(!m.start)return h+action('開始打工','miniStart',true);
  h+='<div class="track"><i id="clock"></i></div>';
  const btn=(s,i)=>action(String(s),'market:'+i);
  if(m.kind==='M-7')return h+(hidden?note(m.labels[0]+' × '+m.quantities[0]+'、'+m.labels[1]+' × '+m.quantities[1],'今天的訂單'):
    m.labels.slice(0,2).map((x,i)=>btn(x+' × '+m.counts[i]+'　＋',i)).join('')+btn('清空',2)+btn('交貨',3));
  if(m.kind==='M-8')return h+'<div class="grid">'+Array.from({length:9},(_,i)=>btn(hidden?(m.targets.includes(i)?'病斑':'葉片'):m.picks.includes(i)?'✓':'葉片',i)).join('')+'</div>';
  if(m.kind==='M-10'&&hidden)return h+note('🍈 '.repeat(m.count),'點收瓜籃');
  if(m.kind==='M-11')return h+btn('旋轉・'+(m.rotation?'直放':'橫放'),16)+'<div class="packShape" style="touch-action:none">拖動貨品 '+(m.rotation?'▣ ↕':'▣ ↔')+'</div><div class="packGrid">'+Array.from({length:16},(_,i)=>'<button data-act="market:'+i+'" data-pack="'+i+'">'+(m.cells.includes(i)?'瓜':'空')+'</button>').join('')+'</div>'+btn('送出這箱',17);
  return h+note(m.prompt)+m.labels.map(btn).join('');
}
function marketNext(m,correct){
  globalThis.StageSfx?.feedback(Number(correct),!correct);
  if(correct)m.done++;else m.mistakes++;
  const j=D.jobs.find(j=>j.id===m.kind);
  if(++m.index>=j.questions){finishMini();return;}
  marketRound(m);persist();render(false);
}
function marketTap(m,i){
  if(!m.start||Date.now()-m.started<m.delay)return;
  if(Date.now()-m.started>=m.limit){marketNext(m,false);return;}
  if(m.kind==='M-11'){
    if(i===16)m.rotation=1-m.rotation;
    else if(i===17){marketNext(m,true);return;}
    else{const other=i+(m.rotation?4:1);if(i>=0&&i<16&&other<16&&(m.rotation||i%4!==3)&&![i,other].some(x=>m.cells.includes(x)))m.cells.push(i,other);}
  }else if(m.kind==='M-7'){
    if(i===3){marketNext(m,m.counts.every((v,k)=>v===m.quantities[k]));return;}
    if(i===2)m.counts=[0,0];else m.counts[i]++;
  }else if(m.kind==='M-8'){
    if(m.picks.includes(i))return;
    if(!m.targets.includes(i)){marketNext(m,false);return;}
    m.picks.push(i);if(m.picks.length===m.targets.length){marketNext(m,true);return;}
  }else{marketNext(m,i===m.answer);return;}
  persist();render(false);
}

function miniSlot(m, wave) {
  return Math.floor(dice(m.kind + '位置' + wave) * 9);
}
function cropSlots(m){
  const first=miniSlot(m,m.index),slots=new Map();
  slots.set(first,'雜草');
  if(dice('雙草'+m.index)<.5)slots.set((first+4)%9,'雜草');
  slots.set((first+2)%9,'瓜苗');return slots;
}
function cropGrid(m){
  const slots=cropSlots(m);
  return '<div class="track"><i id="clock"></i></div><div class="grid">'+Array.from({length:9},(_,i)=>{
    const item=slots.get(i),picked=m.picked?.includes(i);
    return '<button class="tile '+(!item?'empty':'')+'" data-slot="'+i+'" '+(picked?'disabled':'')+'>'+ (picked?'✓':item||'')+'</button>';
  }).join('')+'</div><small>往上滑拔草。</small>';
}
function miniWave() {
  const m = state.mini;
  if (!m?.start) return;
  if(D.jobs.find(j=>j.id===m.kind)?.questions){
    const t=Date.now()-m.started;
    globalThis.StageSfx?.countdown((m.limit-t)/1000);
    if(t>=m.limit){marketNext(m,false);return;}
    if(!m.revealed&&t>=m.delay){m.revealed=true;render(false);}
    const bar=document.getElementById('clock');if(bar)bar.style.width=(100*(1-t/m.limit))+'%';
    return;
  }
  let elapsed = Date.now() - m.start,
    pct = clamp(elapsed / m.duration, 0, 1),
    wave = Math.min(T.targets + T.decoys - 1, Math.floor(pct * (T.targets + T.decoys)));
  globalThis.StageSfx?.countdown((m.duration-elapsed)/1000);
  if (pct >= 1) {
    finishMini();
    return;
  }
  if (m.index !== wave) {
    m.picked=[];
    m.index = wave;
    persist();
    render(false);
  }
  const clock = document.getElementById('clock');
  if (clock) clock.style.width = (1 - pct) * 100 + '%';
}
function hit(slot) {
  const m = state.mini;
  if(!m?.start)return;
  const item=cropSlots(m).get(slot);if(!item||(m.picked||[]).includes(slot))return;
  (m.picked??=[]).push(slot);
  const correct=item==='雜草';
  if(correct)m.done++;else m.mistakes++;
  globalThis.StageSfx?.feedback(Number(correct),!correct);
  render();
}


 function cellText(g,i,t){
   const word=baseCellText(g,i,t), pos=g.sequence.indexOf(i);
   if(g.mode==='paint')return g.marks.includes(i)?'完成':g.label;
   if(g.mode==='find'){
     if(i===arcTarget(g))return g.label;
     return ({snail:'健康葉',vine:'已固定',prune:'主蔓',homeWeed:g.gameStage>=1?'瓜株':'瓜苗',mildew:'健康葉'})[g.kind]||'正常';
   }
   if(g.mode==='avoid'&&g.kind==='bud2')return g.marks.includes(i)?'剪好了':pos<Math.min(g.goal,5)?'側芽':pos%2?'第11～15節結果枝':'主蔓';
   if(['order','trail'].includes(g.mode)&&word!=='·'&&word!=='完成')return word.replace('順序 ',g.label+' ').replace('◎ ','◎ '+g.label+' ').replace('○ ',g.label+' ');
   return word;
 }
 function score(g){
   if(g.mode==='balance')return Math.round(100*clamp(g.goodTime/Math.max(g.duration*.9,g.totalTime),0,1));
   return Math.round(100*clamp((g.hit-g.miss*rules.missPenalty)/g.goal,0,1));
 }
 function resetWave(g){g.marks=[];g.stage=0;g.sequence=sequence();}
 function playCell(g,i){
   if(g.kind==='bud2'&&g.mode==='avoid'){
     const pos=g.sequence.indexOf(i);
     if(g.marks.includes(i))return;
     if(pos>=Math.min(g.goal,5)){g.miss++;g.heal+=cfg.bosses['B-3'].hp.heal;g.hit=Math.max(0,g.hit-g.goal*cfg.bosses['B-3'].hp.heal/g.hp);g.toast='剪錯結果枝，藤魔回血！';return;}
     g.marks.push(i);g.hit++;if(g.marks.length>=Math.min(g.goal,5)&&g.hit<g.goal)resetWave(g);return;
   }
   legacyPlayCell(g,i);
 }
 const custom=new Set(['flash','wire','catch']);
 function points(g){return Array.from({length:g.goal+1},(_,i)=>[.1+.8*i/g.goal,.5+.24*Math.sin(i*2.1+g.variant)])}
 function snailPos(g){let p=g.sequence[g.stage%9];return [(p%3+.5)/3,(Math.floor(p/3)+.5)/3]}
 function drawCustom(g,t){
   StageArt.mount(host);
   const canvas=document.getElementById('farmCanvas');if(!canvas)return;
   const c=canvas.getContext('2d'),w=360,h=320;
   const circle=(x,y,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()};
   const label=(s,x,y,col='#1A1A1A',size=16)=>{c.fillStyle=col;c.font='bold '+size+'px "Zhirisheng Pixel", sans-serif';c.textAlign='center';c.fillText(s,x,y)};
   c.fillStyle='#DDECB3';c.fillRect(0,0,w,h);
   if(g.mode==='flash'){
     c.fillStyle='#1A1A1A';c.fillRect(0,0,w,h);
     c.save();c.beginPath();c.arc(g.player[0]*w,g.player[1]*h,rules.flashLight,0,Math.PI*2);c.clip();c.fillStyle='#3D9257';c.fillRect(0,0,w,h);
     for(let i=0;i<9;i++){let x=(i%3+.5)*120,y=(Math.floor(i/3)+.5)*h/3;circle(x,y,27,'#1A1A1A');}
     let [x,y]=snailPos(g);circle(x*w,y*h,18,'#FAC93C');label('蝸',x*w,y*h+5,'#1A1A1A');
     for(let i=0;i<g.extra;i++){let p=g.sequence[(g.stage+i+1)%9];circle((p%3+.5)*120,(Math.floor(p/3)+.5)*h/3,9,'#A8D175')}
     c.restore();label('拖動光圈找蝸牛',180,304,'#FFF4CC');
   }else if(g.mode==='wire'){
     let p=points(g);c.lineWidth=34;c.strokeStyle='#A8D175';c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x*w,y*h):c.moveTo(x*w,y*h));c.stroke();
     c.lineWidth=2;c.strokeStyle='#3D9257';c.stroke();
     p.forEach(([x,y],i)=>circle(x*w,y*h,i===g.stage?12:6,i<g.stage?'#3D9257':'#FAC93C'));
     label('花粉',p[0][0]*w,p[0][1]*h-20);label('雌花',p.at(-1)[0]*w,p.at(-1)[1]*h-20);
     circle(g.player[0]*w,g.player[1]*h,7,'#FAC93C');label('沿綠色路線送花粉，別碰邊',180,304);
   }else if(g.mode==='catch'){
     for(const o of g.falling){circle(o.x*w,o.y*h,o.bad?9:12,o.bad?'#D96E68':'#FAC93C');label(o.bad?'藥':'粉',o.x*w,o.y*h+4,'#1A1A1A',12)}
     let x=g.player[0]*w;circle(x,280,24,'#FAC93C');c.fillStyle='#1A1A1A';c.fillRect(x-17,273,34,7);label('蜜蜂',x,309);label('左右拖動接花粉，躲開農藥滴',180,22);
   }
 }
 function customTouch(g,x,y,down){
   if(g.mode==='flash'){
     g.player=[x,y];let p=snailPos(g);if(Math.hypot(x-p[0],y-p[1])<rules.flashHitRadius&&g.lastSnail!==g.stage){g.lastSnail=g.stage;g.hit++;g.stage++;if(g.stage%9===0)g.sequence=sequence();}
   }else if(g.mode==='wire'){
     g.player=[x,y];let p=points(g),i=g.stage;
     if(i===0){if(Math.hypot(x-p[0][0],y-p[0][1])<rules.wireTolerance)g.stage=1;return}
     let [a,b]=p[i-1], [d,e]=p[Math.min(i,p.length-1)];let dx=d-a,dy=e-b,k=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1),0,1);
     if(Math.hypot(x-a-k*dx,y-b-k*dy)>rules.wireTolerance){g.miss++;g.stage=0;g.toast='碰到邊了！從起點再來';return}
     if(Math.hypot(x-d,y-e)<rules.wireHitRadius){g.hit=Math.max(g.hit,i);g.stage=i+1}
   }else if(g.mode==='catch'){g.player=[x,.87]}
 }
 function fallingFrame(g,t,dt){
   const drop=bad=>g.falling.push({x:.12+Math.random()*.76,y:0,bad});
   if(t>=g.nextDrop){g.nextDrop=t+rules.dropInterval;drop(false)}
   while(g.poisonDrops<g.extra&&t>=g.duration*(rules.beePoisonFirst+g.poisonDrops*rules.beePoisonSpacing)){
     drop(true);g.poisonDrops++;
   }
   for(const o of g.falling){o.y+=dt*rules.dropSpeed;if(o.y>.79&&o.y<.96&&Math.abs(o.x-g.player[0])<rules.catchRadius){if(o.bad){g.miss++;g.toast='碰到農藥滴！'}else g.hit++;o.y=2}}
   g.falling=g.falling.filter(o=>o.y<1.1);
 }

 // T55-1 佔位圖。字元與色盤沿用 plants.js 和 mascots.js。
 const batchColors={k:'#1A1A1A',G:'#3D9257',g:'#A8D175',n:'#DDECB3',y:'#FAC93C',
   s:'#F5F2A3',b:'#D96E68',c:'#FFF4CC',w:'#FFFFFF',T:'#5E4528',t:'#8B6B3D'};
 const batchSprites={
   melon:['...GG....','..kggk...','.kgsggk..','kgsgggGk.','kgsgggGk.','kggggGGk.','.kGGGGk..','..kkkk...'],
   leaf:['.....GGk','...kkgGk','..kggGk.','.kggGk..','kGGkk...'],
   cucumber:['.....G..','...kkGk.','..kggGk.','..kgGGk.','..kggGk.','.kgGGk..','.kggGk..','..kkk...'],
   old:['....G....','..kkkkk..','.kysyyGk.','kysyyyGk.','kyysyyGk.','kyyysGGk.','.kGGGGk..','..kkkk...'],
   basket:['kkk.....kkk','kykkkkkkkyk','kyyyyyyyyyk','.ktytytytk.','.kyyyyyyyk.','..kkkkkkk..'],
   bowl:['kkkkkkkkkkk','kwwwwwwwwwk','.kccccccck.','..kccccck..','...kkkkk...'],
   deepBowl:['kkkkkkkkkkk','kbbbbbbbbbk','kbbbbbbbbbk','.kbbbbbbbk.','.kbbbbbbbk.','..kkkkkkk..'],
   scoop:['......kkkk','kkkkkkkcck','kcccccccck','.kkkkkkkk.'],
   cart:['kk..........','.kkkkkkkkkk.','.kgggggggGk.','..kkkkkkkk..','...kk..kk...'],
   coin:['..kkkk..','.kyysyk.','kyysyysk','kyysyysk','kyyyyyyk','.kyyyyk.','..kkkk..'],
   note:['kkkkkkkkkkkk','kgnggggggngk','knggnnngggnk','kgnggggggngk','kkkkkkkkkkkk'],
   hand:['...kkkk..','..kcccck.','kkcccccck','kccccccck','.kkkkkkk.'],
 };
 const batchJobs={
   'M-2':'幫鄰居採小黃瓜',
   'M-6':'市場理貨',
   'M-9':'市場收錢找零',
 };
 const batchHints={
   cut:'從幼果數葉，滑過要剪的節位上方。',
   slice:'短滑切過葉腋的嫩芽基部，避開主蔓。',
   scale:'點去皮，拖整勺進碗，點半勺微調。',
   'M-2':'商品瓜向左、老瓜向右，小瓜留藤。',
   'M-6':'核對訂單，相符右滑，不符左滑。',
   'M-9':'點錢入盤，可點回，向上滑交給客人。',
 };
 const batchDemos={
   cut:[batchHints.cut,[[18,59],[42,53],[63,49],[63,61]],'drag'],
   slice:[batchHints.slice,[[54,32],[67,43]],'drag'],
   scale:[batchHints.scale,[[20,63],[27,83],[50,36],[79,83],[79,63]],'drag'],
   'M-2':['商品瓜向左、老瓜向右，小瓜留藤；在空處上滑換段。',[[53,38],[18,57],[53,50],[82,64],[50,34],[50,16]],'drag'],
   'M-6':[batchHints['M-6'],[[50,52],[80,52],[50,52],[20,52]],'drag'],
   'M-9':[batchHints['M-9'],[[25,80],[40,80],[48,64],[48,36]],'drag'],
 };
 const sfx=globalThis.StageSfx;
 if(sfx){
   Object.assign(sfx.demos,batchDemos);
   const showDemo=sfx.demo;
   const tapSteps={scale:[0,3,4],'M-9':[0,1]};
   sfx.demo=(host,spec,seen,start)=>{
     showDemo(host,spec,seen,start);
     if(seen)return;
     const key=sfx.modeKey(spec), taps=tapSteps[key];
     if(!taps)return;
     const animation=host.querySelector('.demoFinger')?.getAnimations?.()[0];
     if(!animation?.effect)return;
     const frames=batchDemos[key][1].flatMap(([x,y],index)=>{
       const position={left:x+'%',top:y+'%',transform:'scale(1)'};
       return taps.includes(index)?[position,{...position,transform:'scale(.76)'},position]:[position];
     });
     animation.effect.setKeyframes(frames);
   };
 }

 let batch=null;
 const canvasWidth=360, canvasHeight=320;
 const inside=(p,x,y,w,h)=>p.x>=x&&p.x<=x+w&&p.y>=y&&p.y<=y+h;
 const point=(x,y)=>({x,y});
 const distance=(p,a,b)=>{
   const dx=b.x-a.x,dy=b.y-a.y;
   const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
   return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
 };
 function board(c){
   function rect(x,y,w,h,color){c.fillStyle=batchColors[color];c.fillRect(Math.round(x),Math.round(y),w,h);}
   function panel(x,y,w,h,color='c'){rect(x,y,w,h,'k');rect(x+2,y+2,w-4,h-4,color);}
   function label(value,x,y,size=17,color='k'){
     c.textAlign='center';c.font='bold '+size+'px "Zhirisheng Pixel", sans-serif';
     c.fillStyle=batchColors[color];c.fillText(value,x,y);
   }
   function sprite(name,x,y,scale=4,flip=false,heightScale=scale){
     const rows=batchSprites[name],width=Math.max(...rows.map(row=>row.length));
     rows.forEach((row,j)=>[...row].forEach((color,i)=>{
       if(color!=='.')rect(x+(flip?width-1-i:i)*scale,y+j*heightScale,scale,heightScale,color);
     }));
   }
   function stem(a,b,width,color='G'){
     const steps=Math.ceil(Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))/3)||1;
     for(let n=0;n<=steps;n++)rect(a.x+(b.x-a.x)*n/steps-width/2,a.y+(b.y-a.y)*n/steps-width/2,width,width,color);
   }
   rect(0,0,canvasWidth,canvasHeight,'n');
   return {rect,panel,label,sprite,stem};
 }
 function outcome(b,points,message,correct,advance=true){
   b.score+=points;
   b.message=message;
   globalThis.StageSfx?.feedback(Number(correct),!correct);
   if(advance)b.advanceAt=Date.now()+360;
 }

 function tipGeometry(b){
   const direction=b.round===0?1:-1;
   const x=n=>direction===1?44+n*44:316-n*44;
   const nodes=Array.from({length:6},(_,i)=>point(x(i+1),151+(i%2?9:-5)));
   const cuts=nodes.map((node,i)=>point(node.x+direction*22,(node.y+(nodes[i+1]?.y??151))/2));
   return {direction,nodes,cuts,fruit:point(x(0),164),tip:point(x(6)+direction*32,151)};
 }
 const cutBatch={
   rounds:2,
   draw(b,v){
     const {direction,nodes,cuts,fruit,tip}=tipGeometry(b);
     v.panel(87,12,186,42,'s');v.label('留葉牌　'+b.keep+' 片',180,40,20);
     v.stem(point(fruit.x,80),point(fruit.x,257),10,'k');
     v.stem(point(fruit.x,80),point(fruit.x,257),6);
     const stops=[fruit,...nodes,tip];
     const visible=b.cut===null?stops:[...stops.slice(0,b.cut+1),b.cut<0?fruit:cuts[b.cut-1]??fruit];
     for(let i=1;i<visible.length;i++)v.stem(visible[i-1],visible[i],7);
     if(b.cut!==-1)v.sprite('melon',fruit.x-17,fruit.y+15,4);
     nodes.slice(0,b.cut===null?nodes.length:Math.max(0,b.cut)).forEach((p,i)=>{
       const y=p.y+(i%2?25:-28);
       v.stem(p,point(p.x,y),4);v.sprite('leaf',p.x-12,y-10,3,direction<0);
     });
     if(b.cut===null){
       v.sprite('leaf',tip.x-9,tip.y-6,2,direction<0);
       cuts.forEach(p=>v.rect(p.x-2,p.y-2,4,4,'s'));
     }else if(b.cut>0){
       const p=cuts[b.cut-1];v.rect(p.x-3,p.y-7,6,14,'t');
     }
     v.label(direction===1?'幼果　→　梢端':'梢端　←　幼果',180,284);
   },
   reset(b){b.keep=2+(b.variant+2*b.round)%4;b.cut=null;},
   act(b,a,z){
     if(Math.hypot(z.x-a.x,z.y-a.y)<16)return;
     const {cuts,fruit,nodes}=tipGeometry(b);
     const gap=12-3*b.challenge;
     const meetsMain=(a.x-fruit.x)*(z.x-fruit.x)<=0&&a.x!==z.x;
     const mainY=meetsMain?a.y+(z.y-a.y)*(fruit.x-a.x)/(z.x-a.x):NaN;
     const fruitHit=distance(point(fruit.x,194),a,z)<22;
     const branchBase=point((fruit.x+nodes[0].x)/2,(fruit.y+nodes[0].y)/2);
     if((mainY>=80&&mainY<=257)||fruitHit||distance(branchBase,a,z)<gap){
       b.cut=-1;outcome(b,0,'傷到幼果或主蔓，這株 0 分',false);return;
     }
     const cut=[...cuts].sort((p,q)=>distance(p,a,z)-distance(q,a,z))[0];
     if(distance(cut,a,z)>gap)return;
     b.cut=cuts.indexOf(cut)+1;
     outcome(b,b.cut===b.keep?50:20,'留下 '+b.cut+' 片葉',b.cut===b.keep);
   },
   drag(b,v,a,z){v.stem(a,z,3,'w');},
 };

 function axils(b){
   return Array.from({length:4},(_,i)=>{
     const side=(b.variant+i)%2?-1:1,y=70+i*62;
     const slope=i%2?-28:20;
     const leaf=point(180+side*63,y+slope);
     const gap=23-b.challenge*(i<2?14:20);
     return {base:point(180,y),bud:point(180+side*32,y+slope/2-gap),leaf,side};
   });
 }
 const sliceBatch={
   rounds:1,
   reset(b){b.nodes=[null,null,null,null];},
   draw(b,v){
     v.stem(point(180,36),point(180,270),12,'k');
     v.stem(point(180,36),point(180,270),7);
     axils(b).forEach(({base,bud,leaf,side},i)=>{
       const result=b.nodes[i];
       v.stem(base,leaf,5);v.sprite('leaf',leaf.x-22,leaf.y-15,5,side<0);
       if(result===null){
         v.stem(base,bud,4,'t');v.sprite('leaf',bud.x-7,bud.y-4,2,side<0);
       }
       if(result!==null){
         v.rect(base.x+side*14-3,base.y-6,6,8,result?'t':'b');
         v.label(result?'✓':'×',side>0?75:285,base.y+5,24,result?'G':'T');
       }
     });
     v.label('短滑芽基　｜　保留葉柄',180,295);
   },
   act(b,a,z){
     const length=Math.hypot(z.x-a.x,z.y-a.y);
     if(length<11||length>86)return;
     const center=point((a.x+z.x)/2,(a.y+z.y)/2);
     const rows=axils(b);
     const node=rows.reduce((near,p)=>Math.abs(p.base.y-center.y)<Math.abs(near.base.y-center.y)?p:near);
     const i=rows.indexOf(node);
     if(b.nodes[i]!==null||Math.abs(node.base.y-center.y)>36||Math.abs(center.x-180)>76)return;
     const {base,bud}=node;
     const gap=13-3*b.challenge;
     const budBase=point(base.x+(bud.x-base.x)*.52,base.y+(bud.y-base.y)*.52);
     const main=[a.x,z.x].some(x=>Math.abs(x-180)<7)||(a.x-180)*(z.x-180)<0;
     const success=!main&&distance(budBase,a,z)<=gap;
     b.nodes[i]=success;
     outcome(b,success?25:0,success?'剪掉側芽，保留葉柄':main?'切到主蔓，這節 0 分':'剪偏了，這節 0 分',
       success,b.nodes.every(result=>result!==null));
   },
   drag(b,v,a,z){v.stem(a,z,3,'w');},
 };

 const scoopBox=[27,232,136,62],halfBox=[196,232,137,62],scaleBowl=[104,77,152,81];
 const tareBox=[27,164,90,51],weighBox=[241,164,92,51];
 const scaleBatch={
   rounds:2,
   reset(b){
     b.tared=false;b.fertilizer=0;
     b.empty=b.round===0?2:3+Math.round(3*b.challenge);
     b.target=(b.round===0?4+2*(b.variant%2):6)+(b.round===1||b.variant%2===0?1:0);
     b.halfOnly=b.round===1&&b.challenge>=.48;
   },
   draw(b,v){
     v.panel(89,9,182,43,'s');v.label('目標淨重　'+b.target+' 格',180,37,19);
     v.sprite(b.round?'deepBowl':'bowl',125,82,10);
     for(let i=0;i<Math.min(b.fertilizer,13);i++)v.rect(137+i*7,87+(i%2)*7,5,5,'T');
     v.panel(120,164,120,51,'w');
     v.label((b.tared?'淨重 ':'總重 ')+(b.fertilizer+(b.tared?0:b.empty)),180,195,18);
     v.panel(...tareBox,b.tared?'g':'c');v.label(b.tared?'已歸零':'去皮',72,195);
     v.panel(...weighBox,'g');v.label('送秤',287,195);
     const halfOnly=b.halfOnly&&b.target-b.fertilizer<2;
     v.panel(...scoopBox,halfOnly?'n':'c');v.sprite('scoop',35,255,3);v.label('拖整勺 ＋2',111,268,15);
     v.panel(...halfBox,'c');v.sprite('scoop',205,257,2);v.label('點半勺 ＋1',272,268,15);
     if(halfOnly)v.label('剩餘只有半勺',180,314,13);
   },
   act(b,a,z){
     const tap=Math.hypot(z.x-a.x,z.y-a.y)<12;
     const limited=b.halfOnly&&b.target-b.fertilizer<2;
     if(tap&&inside(a,...tareBox)&&!b.fertilizer){b.tared=true;b.message='空碗已歸零';}
     else if(!tap&&inside(a,...scoopBox)&&inside(z,...scaleBowl)&&!limited)b.fertilizer+=2;
     else if(tap&&inside(a,...halfBox)&&(!b.halfOnly||b.fertilizer<b.target))b.fertilizer++;
     else if(tap&&inside(a,...weighBox)){
       const difference=Math.abs(b.fertilizer-b.target);
       const points=(b.tared?15:0)+Math.max(0,35-7*difference);
       outcome(b,points,(b.tared?'已歸零':'未去皮')+'，淨重 '+b.fertilizer+' 格',points===50);
     }
   },
   drag(b,v,a,z){
     if(inside(a,...scoopBox)&&(!b.halfOnly||b.target-b.fertilizer>=2))v.sprite('scoop',z.x-20,z.y-29,4);
   },
 };

 const cucumbers=['market','old','small'];
 function cucumberSlots(b){
   return b.fruit[b.round].map((kind,i)=>({kind,x:i===0?76:220,y:i===0?90:100}));
 }
 const cucumberBatch={
   rounds:5,
   init(b){
     b.fruit=Array.from({length:5},(_,i)=>
       (b.variant+i)%2===0?['market',i%2?'small':'old']:[i%2?'small':'old','market']);
     b.picked=b.fruit.map(()=>[false,false]);
   },
   draw(b,v){
     v.stem(point(38,65),point(322,60),8);
     v.sprite('leaf',54,34,4);v.sprite('leaf',259,31,4,true);
     cucumberSlots(b).forEach(({kind,x,y},i)=>{
       const picked=b.picked[b.round][i];
       v.stem(point(x+24,62),point(x+24,y+4),4);
       if(picked){v.rect(x+20,y,8,8,'t');return;}
       if(kind==='old')v.sprite('old',x+2,y,6,false,b.challenge>.45?7:8);
       else if(kind==='market')v.sprite('cucumber',x+3,y,7);
       else v.sprite('cucumber',x+12,y,4,false,b.challenge>.45?6:4);
     });
     v.panel(13,203,135,96,'c');v.sprite('basket',54,214,5);v.label('← 商品籃',80,279);
     v.panel(212,203,135,96,'s');v.sprite('basket',251,214,5);v.label('另收籃 →',280,279);
     v.label(b.round===4?'↑ 完成':'↑ 下一段',180,194,16);
   },
   act(b,a,z){
     const dx=z.x-a.x,dy=z.y-a.y;
     const i=cucumberSlots(b).findIndex(({x,y})=>inside(a,x-9,y-7,74,71));
     if(i<0){
       if(dy<-31&&Math.abs(dx)<-dy&&inside(a,13,35,334,265)){
         const old=b.fruit[b.round].indexOf('old');
         if(old!==-1&&!b.picked[b.round][old]){
           b.picked[b.round][old]=true;
           outcome(b,-15,'漏收過老瓜 −15',false);
         }else nextBatchRound(b);
       }
       return;
     }
     if(b.picked[b.round][i])return;
     const side=inside(z,13,203,135,96)?'market':inside(z,212,203,135,96)?'old':
       Math.abs(dx)>35&&Math.abs(dx)>=Math.abs(dy)?(dx<0?'market':'old'):null;
     if(!side)return;
     b.picked[b.round][i]=true;
     const kind=b.fruit[b.round][i];
     const points=kind===side?(kind==='market'?20:0):kind==='market'?0:-15;
     const message=kind===side?(kind==='market'?'商品瓜 ＋20':'老瓜已另收'):kind==='small'?'採到小瓜 −15':kind==='old'?'混入老瓜 −15':'商品瓜放錯籃';
     outcome(b,points,message,kind===side,false);
   },
   finalScore(b){
     let score=b.score;
     b.fruit.forEach((fruit,i)=>fruit.forEach((kind,j)=>{
       if(kind==='old'&&!b.picked[i][j])score-=15;
     }));
     return score;
   },
   drag(b,v,a,z){
     const i=cucumberSlots(b).findIndex(({x,y})=>inside(a,x-9,y-7,74,71));
     if(i===-1||b.picked[b.round][i])return;
     const kind=b.fruit[b.round][i];
     v.sprite(kind==='old'?'old':'cucumber',z.x-15,z.y-44,kind==='small'?3:4);
   },
 };

 function marketTag(tag){return tag.item+'　'+tag.size+'　'+tag.id+' 號';}
 const sortBatch={
   rounds:5,
   init(b){
     const sizes=['大籃','中籃','小籃'];
     const order={item:marketItems[b.variant%marketItems.length],size:sizes[b.variant%3],id:12+b.variant%5};
     b.order=order;
     const wrong=[{...order,item:marketItems[(b.variant+1)%marketItems.length]},
       {...order,size:sizes[(b.variant+1)%3]},{...order,id:order.id+1}];
     const tags=b.challenge<.4?[order,wrong[0],order,wrong[0],order]:
       [order,wrong[0],order,wrong[1],wrong[2]];
     // 先從品項開始，規格與籃號的錯貨留到後面。
     if(b.variant%2)[tags[0],tags[1]]=[tags[1],tags[0]];
     b.tags=tags;
   },
   draw(b,v){
     v.panel(20,10,320,73,'s');v.sprite('cart',35,26,4);v.label('推車訂單',211,36,15);
     v.label(marketTag(b.order),211,63,19);
     v.panel(52,99,256,111,'w');v.sprite('basket',150,111,5);
     v.label(marketTag(b.tags[b.round]),180,185,22);
     v.panel(13,229,154,65,'c');v.label('← 待退區',90,269);
     v.panel(193,229,154,65,'g');v.label('推車 →',270,269);
   },
   act(b,a,z){
     const dx=z.x-a.x;
     if(!inside(a,50,89,260,127)||Math.abs(dx)<36)return;
     const accepts=dx>0, tag=b.tags[b.round];
     const matches=tag.item===b.order.item&&tag.size===b.order.size&&tag.id===b.order.id;
     const correct=matches===accepts;
     outcome(b,correct?20:0,correct?(accepts?'核對相符，已收貨':'攔下錯貨'):(accepts?'錯貨進了推車':'退回了相符的貨'),correct);
   },
   drag(b,v,a,z){
     if(inside(a,50,89,260,127))v.sprite('basket',z.x-28,z.y-48,5);
   },
 };

 const denominations=[1,5,10,20,50,100];
 const tillX=i=>12+i*57;
 const changeBatch={
   rounds:2,
   reset(b){
     b.paid=b.round===0?50:200;
     b.change=b.round===0?10+(b.variant%3)*5:b.challenge>=.42?113+2*(b.variant%3):51+(b.variant%3)*10;
     b.coins=denominations.map(()=>0);
   },
   draw(b,v){
     v.panel(23,11,314,53,'s');v.label('售價 $'+(b.paid-b.change)+'　｜　實收 $'+b.paid,180,44,22);
     v.sprite('hand',157,78,5);v.label('↑ 滑給客人',180,127,16);
     v.panel(12,140,336,100,'c');
     v.label('找零托盤　$'+b.coins.reduce((sum,count,i)=>sum+count*denominations[i],0),180,167,18);
     denominations.forEach((value,i)=>{
       if(b.coins[i]){v.panel(tillX(i)+3,182,48,48,'w');v.label(value+'×'+b.coins[i],tillX(i)+27,212,14);}
       v.panel(tillX(i),250,54,62,'w');
       v.sprite(value>=100?'note':'coin',tillX(i)+(value>=100?14:17),255,2);
       v.label('$'+value,tillX(i)+27,299,16);
     });
   },
   act(b,a,z){
     const dx=z.x-a.x,dy=z.y-a.y;
     if(inside(a,12,140,336,100)&&dy<-35&&-dy>Math.abs(dx)){
       const amount=b.coins.reduce((sum,count,i)=>sum+count*denominations[i],0);
       outcome(b,amount===b.change?50:0,'交付 $'+amount+'，應找 $'+b.change,amount===b.change);
     }else if(Math.hypot(dx,dy)<13){
       const index=denominations.findIndex((_,i)=>inside(a,tillX(i),250,54,62));
       const back=denominations.findIndex((_,i)=>inside(a,tillX(i)+3,182,48,48));
       if(index>=0)b.coins[index]++;
       else if(back>=0&&b.coins[back])b.coins[back]--;
     }
   },
   drag(b,v,a,z){
     if(inside(a,12,140,336,100))v.sprite('coin',z.x-16,z.y-32,4);
   },
 };
 const batchModes={cut:cutBatch,slice:sliceBatch,scale:scaleBatch,'M-2':cucumberBatch,'M-6':sortBatch,'M-9':changeBatch};

 function nextBatchRound(b){
   if(++b.round>=b.mode.rounds){finish(b.mode.finalScore?.(b)??b.score);return;}
   b.advanceAt=null;b.message='';b.mode.reset?.(b);
 }
 function batchTick(){
   const b=batch;
   if(!b)return;
   const now=Date.now(),left=b.duration-(now-b.started)/1000;
   globalThis.StageSfx?.countdown(left);
   if(left<=0){finish(b.mode.finalScore?.(b)??b.score);return;}
   if(b.advanceAt!==null&&now>=b.advanceAt){
     nextBatchRound(b);
     if(batch!==b)return;
   }
   const view=board(b.canvas.getContext('2d'));
   b.mode.draw(b,view);
   if(b.press?.last)b.mode.drag?.(b,view,b.press.point,b.press.last);
   document.getElementById('batchClock').textContent='剩 '+Math.ceil(left)+' 秒';
   document.getElementById('batchScore').textContent=clamp(b.score,0,100)+' 分';
   document.getElementById('batchRound').textContent=(b.round+1)+'／'+b.mode.rounds;
   const status=document.getElementById('batchMessage');
   const message=b.message||batchHints[b.key];
   if(status.textContent!==message)status.textContent=message;
   frame=requestAnimationFrame(batchTick);
 }
 function startBatch(key,spec){
   const short=key==='slice';
   const stage=rules.stageDifficulty[spec.stage??0]??1;
   const variety=rules.difficultyTime[(spec.difficulty??3)-1]??1;
   const ease=spec.seconds!==undefined?spec.seconds/rules.seconds:stage*variety;
   const start=Date.now();
   const b=batch={key,mode:batchModes[key],round:0,score:0,started:start,advanceAt:null,message:'',
     variant:spec.variant??0,challenge:1-clamp((ease-.9)/.64,0,1),
     duration:clamp((short?8.9:10.8)*ease,short?8:10,short?10:12)};
   b.mode.init?.(b);b.mode.reset?.(b);
   host.innerHTML=(spec.job?head('鄰田打工',batchJobs[key]):'')+
     '<div class="batch-mini"><div class="arcStatus"><b id="batchClock"></b><b id="batchRound"></b><b id="batchScore"></b></div>'+
     '<p id="batchMessage" aria-live="polite"></p><canvas id="farmCanvas" width="360" height="320" aria-label="'+
     escapeHTML(spec.title||batchJobs[key]||batchHints[key])+'"></canvas></div>';
   const canvas=b.canvas=document.getElementById('farmCanvas');
   const location=e=>{
     const rect=canvas.getBoundingClientRect();
     return point((e.clientX-rect.left-canvas.clientLeft)*canvasWidth/canvas.clientWidth,
       (e.clientY-rect.top-canvas.clientTop)*canvasHeight/canvas.clientHeight);
   };
   canvas.addEventListener('pointerdown',e=>{
     if(batch!==b||b.advanceAt!==null||b.press||e.button!==0)return;
     b.press={id:e.pointerId,point:location(e)};
     canvas.setPointerCapture(e.pointerId);
   });
   canvas.addEventListener('pointermove',e=>{
     if(b.press?.id===e.pointerId)b.press.last=location(e);
   });
   canvas.addEventListener('pointerup',e=>{
     if(b.press?.id!==e.pointerId)return;
     const a=b.press.point;b.press=null;
     if(batch===b&&Date.now()-b.started<b.duration*1000)b.mode.act(b,a,location(e));
   });
   for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
     if(b.press?.id===e.pointerId)b.press=null;
   });
   batchTick();
 }

 function finish(scoreValue){
   if(done)globalThis.StageSfx?.play('finish');
   const cb=done;done=null;cancelAnimationFrame(frame);clearInterval(miniTimer);held=false;g=null;batch=null;state.mini=null;if(cb)cb(clamp(Math.round(scoreValue),0,100));
 }
 function tick(){
   if(!g)return;const t=arcTime(g),dt=clamp(t-g.frame,0,.15);g.frame=t;
   if(g.mode==='balance'){g.knob=clamp(g.knob+dt*.10*Math.sin(t*(1.4+g.variant*.09)+g.variant+.7),0,1);g.totalTime+=dt;if(Math.abs(g.knob-waterTarget(g,t))<=targetWidth(g))g.goodTime+=dt;}
   if(g.mode==='plane')flyFrame(g,t,dt);
   if(g.mode==='catch')fallingFrame(g,t,dt);
   globalThis.StageSfx?.feedback(Math.max(0,g.hit-g.lastVisualHit),g.miss>(g.lastVisualMiss||0),!!g.hp);
   globalThis.StageSfx?.countdown(g.duration-t);
   if(t>=g.duration||g.hit>=g.goal||(g.kind==='feed'&&g.mode==='timing'&&g.attempts>=rules.pourAttempts)){finish(score(g));return}
   if(custom.has(g.mode))drawCustom(g,t);else drawArc(g,t);
   let el=document.getElementById('arcClock');if(el)el.textContent='剩 '+Math.ceil(g.duration-t)+' 秒';
   el=document.getElementById('arcScore');if(el)el.textContent='操作 '+score(g)+' 分';
   if(g.hp&&g.hit>g.lastVisualHit){
    const portrait=host.querySelector('.fight-portrait');
    if(portrait?.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)portrait.animate([{filter:'brightness(0) invert(1)'},{filter:'none'}],{duration:150,easing:'steps(2,end)'});
   }
   g.lastVisualHit=g.hit;
   const beat=g.hp?Math.floor(t/rules.bossAttackEvery):0;
   if(g.hp&&(g.miss>(g.lastVisualMiss||0)||beat>(g.lastBeat||0)))StageArt.react(host.querySelector('.fight-portrait canvas[data-sprite]'),'attack');
   g.lastBeat=beat;
   g.lastVisualMiss=g.miss;
   el=document.getElementById('fightHp');if(el&&g.hp){el.style.width=100*(1-clamp(g.hit/g.goal,0,1))+'%';}
   el=document.getElementById('fightHpText');if(el&&g.hp)el.textContent=Math.round(g.hp*(1-clamp(g.hit/g.goal,0,1)))+' HP';
   el=document.getElementById('arcToast');if(el)el.textContent=g.toast||'';
   frame=requestAnimationFrame(tick);
 }
 function pointer(ev){
   if(!g)return;ev.preventDefault();let r=ev.currentTarget.getBoundingClientRect(),x=clamp((ev.clientX-r.left)/r.width,0,.999),y=clamp((ev.clientY-r.top)/r.height,0,.999),down=ev.type==='pointerdown';
   if(down){held=true;lastCell=-1;ev.currentTarget.setPointerCapture(ev.pointerId)}if(!held)return;
   if(custom.has(g.mode))customTouch(g,x,y,down);
   else if(g.mode==='plane')g.player=[clamp(x,.04,.96),clamp(y,.3,.95)];
   else if(down||['paint','trail'].includes(g.mode)){let i=cellFor(x*360,y*320);if(lastCell!==i){lastCell=i;playCell(g,i)}}
 }
 function start(hostEl,spec,onDone){
   stop();host=hostEl;done=onDone;
   if(batchJobs[spec.job]){startBatch(spec.job,spec);return;}
   if(spec.job){startJob(spec.job,spec.seconds);return;}
   // 舊存檔的就緒畫面也改用依序點除。
   const [kind,storedMode]=spec.mode.split('/');
   const mode=kind==='homeWeed'&&storedMode==='slice'?'order':storedMode;
   if(batchModes[mode]){startBatch(mode,spec);return;}
   const base=kind==='feed'&&mode==='timing'?rules.pourAttempts:rules.targets[mode]||1,goal=(spec.hp?Math.max(1,Math.round(base*spec.hp/rules.bossBase)):base)+(mode==='flash'?spec.extra||0:0);
   const duration=spec.seconds??(spec.hp?rules.bossSeconds:rules.seconds*rules.difficultyTime[(spec.difficulty||3)-1]);
   g={kind,mode,title:spec.title,hint:spec.hint,label:spec.label||spec.title,gameStage:spec.stage??0,variant:spec.variant||0,context:{id:'pest'+(spec.variant%3||0),value:1},goal,duration,green:spec.green||.14,hp:spec.hp||0,extra:spec.extra||0,sequence:kind==='vine'&&['trail','order'].includes(mode)?bottomUpSequence():sequence(),start:Date.now(),elapsed:0,lastVisualHit:0,hit:0,miss:0,marks:[],stage:0,values:[0,0,0],knob:.5,player:[.5,.82],shots:[],hazards:[],nextShot:0,nextHazard:0,frame:0,goodTime:0,totalTime:0,power:1,falling:[],nextDrop:0,poisonDrops:0,attempts:0,heal:0};
   state.daily.arc=g;
   host.innerHTML=(g.hp?'<div class="fight-portrait">'+StageArt.boss(kind==='snail'?'B-1':kind==='bud2'?'B-3':'B-5')+'</div><div class="fightStatus"><div class="hp"><i id="fightHp"></i></div><span id="fightHpText">'+g.hp+' HP</span></div>':'')+'<div class="arcStatus"><b id="arcClock"></b><b id="arcScore"></b></div><canvas id="farmCanvas" width="360" height="320" aria-label="'+escapeHTML(spec.title)+'"></canvas><p id="arcToast" aria-live="polite"></p>';
   StageArt.mount(host);
   const canvas=document.getElementById('farmCanvas');canvas.addEventListener('pointerdown',pointer);canvas.addEventListener('pointermove',pointer);for(const e of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(e,()=>{held=false;lastCell=-1});tick();
 }
 function render(){
   if(!state.mini)return;const m=state.mini,j=D.jobs.find(x=>x.id===m.kind);host.innerHTML=j.questions?marketView(m):head('鄰田打工',j.name)+note(j.hint)+cropGrid(m);
   host.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>marketTap(m,Number(b.dataset.act.split(':')[1])));
   host.querySelectorAll('[data-slot]').forEach(b=>{let y;b.onpointerdown=e=>{y=e.clientY;b.setPointerCapture(e.pointerId)};b.onpointerup=e=>{if(y-e.clientY>12)hit(Number(b.dataset.slot))};b.onkeydown=e=>{if(e.key==='Enter')hit(Number(b.dataset.slot))}});
 }
 function finishMini(){const m=state.mini;if(!m)return;const j=D.jobs.find(x=>x.id===m.kind);let ratio=m.kind==='M-11'?m.cells.length/16:j.questions?m.done/j.questions-m.mistakes*D.job.penalty:m.done/T.targets-m.mistakes*D.job.penalty;finish(100*clamp(ratio,0,1))}
 function startJob(id,seconds){jobCache={};state.mini={kind:id,duration:(seconds??D.job.seconds)*1000,start:Date.now(),index:0,done:0,mistakes:0};if(D.jobs.find(x=>x.id===id)?.questions)marketRound(state.mini);render();miniTimer=setInterval(miniWave,80)}
 function stop(){globalThis.StageSfx?.reset();cancelAnimationFrame(frame);clearInterval(miniTimer);held=false;g=null;batch=null;state.mini=null;done=null}
 return {start,stop,jobNames:{...Object.fromEntries(D.jobs.map(j=>[j.id,j.name])),...batchJobs}};
})();
