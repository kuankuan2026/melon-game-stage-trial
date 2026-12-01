/* 共用音效與操作示範，獨立於小遊戲的計分與時鐘。 */
globalThis.StageSfx = (() => {
  const tones = {
    click: ['square', .055, [520]],
    hit: ['triangle', .11, [660, 880]],
    miss: ['triangle', .14, [290, 185]],
    combo: ['triangle', .13, [740, 990]],
    tick: ['square', .06, [820]],
    finish: ['triangle', .24, [660, 550, 740]],
    clear: ['triangle', .42, [523, 659, 784, 1047]],
    bossHit: ['sawtooth', .09, [230, 145]],
    bossDefeat: ['triangle', .53, [392, 494, 587, 784, 988]]
  };
  const setting = 'zhirisheng.sfx.enabled';
  let enabled = true, audio, master;
  let streak = 0, lastSecond;
  try { enabled = localStorage.getItem(setting) !== 'off'; } catch {}

  function unlock() {
    if (!enabled) return;
    try {
      if (!audio) {
        const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Context) return;
        audio = new Context();
        master = audio.createGain();
        master.gain.value = .045;
        master.connect(audio.destination);
      }
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch {}
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    if (master) master.gain.value = enabled ? .045 : 0;
    try { localStorage.setItem(setting, enabled ? 'on' : 'off'); } catch {}
  }

  function play(name) {
    if (!enabled || !master || !tones[name]) return;
    const [wave, duration, notes] = tones[name];
    const pitch = name === 'combo' ? 2 ** (Math.min(12, Math.max(0, streak - 2) * 2) / 12) : 1;
    const start = audio.currentTime, stop = start + duration;
    const osc = audio.createOscillator(), envelope = audio.createGain();
    osc.type = wave;
    notes.forEach((hz, i) => osc.frequency.setValueAtTime(hz * pitch, start + i * duration / notes.length));
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(.65, start + .008);
    envelope.gain.exponentialRampToValueAtTime(.001, stop);
    osc.connect(envelope);
    envelope.connect(master);
    osc.onended = () => { osc.disconnect(); envelope.disconnect(); };
    osc.start(start);
    osc.stop(stop);
  }

  function feedback(hit, miss, boss = false) {
    if (miss) { streak = 0; play('miss'); }
    if (hit) {
      streak += hit;
      play(streak > 1 ? 'combo' : 'hit');
      if (boss) play('bossHit');
    }
  }

  function countdown(seconds) {
    const second = Math.ceil(seconds);
    if (second > 0 && second <= 3 && second !== lastSecond) play('tick');
    lastSecond = second;
  }

  // 座標是示範板上的百分比。每列依序為操作提示、指尖停靠點及手勢。
  const demos = {
    paint: ['按住掃過每一格', [[18,32],[80,32],[80,65],[18,65]], 'drag'],
    slice: ['按住手指，滑過要清掉的目標', [[18,72],[48,48],[80,24]], 'drag'],
    avoid: ['點選目標，避開要留下的位置', [[22,60],[72,32]], 'tap'],
    memory: ['記住亮起的順序，再照順序點', [[25,60],[52,28],[78,60]], 'tap'],
    order: ['從第一個開始，依序點選', [[22,65],[50,50],[78,30]], 'tap'],
    trail: ['按住，沿路線一路往上滑', [[26,78],[60,58],[38,36],[66,18]], 'drag'],
    timing: ['等指針進入綠區，再點一下', [[50,50]], 'wait'],
    find: ['找到指定的目標，點一下', [[62,45]], 'tap'],
    scale: ['點選合適的勺子，再點確認', [[22,30],[48,30],[76,70]], 'tap'],
    balance: ['輕點左邊或右邊，微調位置', [[24,55],[76,55]], 'tap'],
    plane: ['按住飛機，左右移動閃避', [[20,66],[50,40],[78,64]], 'drag'],
    flash: ['拖動光圈，照向蝸牛', [[25,68],[45,38],[75,46]], 'drag'],
    cut: ['等剪刀進入綠區，點一下停手', [[50,50]], 'wait'],
    wire: ['拖著花粉沿線走，別碰到邊', [[14,68],[40,68],[62,32],[84,32]], 'drag'],
    catch: ['左右拖動，接住落下的花粉', [[22,72],[70,72],[44,72]], 'drag'],
    'M-1': ['從雜草下方往上滑', [[48,78],[48,22]], 'drag'],
    'M-2': ['點要採的小黃瓜，留下小果', [[28,48],[70,60]], 'tap'],
    'M-6': ['看清出貨單，點對應的蔬果', [[60,48]], 'tap'],
    'M-7': ['記住數量，點選蔬果後交貨', [[25,40],[25,40],[74,68]], 'tap'],
    'M-8': ['記住病斑的位置，再逐一點選', [[28,35],[70,65]], 'tap'],
    'M-9': ['算好找零，點選金額', [[64,55]], 'tap'],
    'M-10': ['記住瓜的數量，再點選答案', [[36,50]], 'tap'],
    'M-11': ['點選旋轉，再點空格放入貨品', [[25,72],[62,38]], 'tap']
  };
  const modeKey = spec => spec.job || spec.mode.split('/').pop();
  let cancelDemo;

  function reset() {
    cancelDemo?.();
    streak = 0;
    lastSecond = undefined;
  }

  function demo(host, spec, seen, start) {
    const row = demos[modeKey(spec)];
    if (seen || !row) { start(); return; }
    const [hint, points, gesture] = row;
    const box = document.createElement('section');
    box.className = 'gestureDemo';
    box.setAttribute('aria-label', '操作示範');
    const trail = points.map(([x,y]) => [2*x,y].join(',')).join(' ');
    const marks = points.map(([x,y],i) => '<circle cx="'+(2*x)+'" cy="'+y+'" r="5"/><text x="'+(2*x)+'" y="'+(y+2)+'">'+(i+1)+'</text>').join('');
    box.innerHTML = '<h2>操作示範</h2><p>'+hint+'</p><div class="gestureBoard"><svg viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true">'+
      (gesture==='wait'?'<rect x="24" y="44" width="152" height="12" fill="#dfd6b9"/><rect x="84" y="44" width="32" height="12" fill="#69b078"/>':
      (gesture==='drag'?'<polyline points="'+trail+'"/>':'')+marks)+'</svg><span class="demoFinger" aria-hidden="true">👆</span></div><button type="button">跳過</button>';
    host.replaceChildren(box);
    const finger = box.querySelector('.demoFinger');
    const frames = [];
    for (const [x,y] of points) {
      const pos = { left:x+'%',top:y+'%' };
      if (gesture==='tap') frames.push({...pos,transform:'scale(1.15)'},{...pos,transform:'scale(.78)'},{...pos,transform:'scale(1.1)'});
      else frames.push(pos);
    }
    if (gesture==='wait') {
      frames.splice(0,1,{left:'15%',top:'50%'},{left:'50%',top:'50%',offset:.68},{left:'50%',top:'50%',transform:'scale(.75)'});
    }
    Object.assign(finger.style,frames[0]);
    finger.animate?.(frames,{duration:2000,easing:'ease-in-out',fill:'forwards'});
    const finish = () => { cancel(); if (host.isConnected) start(); };
    const timer = setTimeout(finish,2400);
    const cancel = () => { clearTimeout(timer); box.remove(); cancelDemo=undefined; };
    cancelDemo = cancel;
    box.querySelector('button').onclick = finish;
  }

  const button = globalThis.document?.getElementById('soundToggle');
  if (button) {
    const refresh = () => {
      button.textContent = enabled ? '🔊' : '🔇';
      button.setAttribute('aria-pressed',String(enabled));
      button.setAttribute('aria-label',enabled?'關閉音效':'開啟音效');
    };
    refresh();
    document.addEventListener('click', e => { if(e.isTrusted && e.target!==button) unlock(); }, true);
    button.onclick = () => { setEnabled(!enabled); if(enabled){unlock();play('click');} refresh(); };
  }
  return {tones,demos,modeKey,demo,reset,unlock,play,feedback,countdown,setEnabled,get enabled(){return enabled;}};
})();
