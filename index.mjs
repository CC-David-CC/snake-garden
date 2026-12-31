import './style.css';
import {el,setText,button,tool,icon,check,pane,journal,Mixer,bindWindow,soundPanel,syncSound,imageURL} from './cabinet.mjs';
import {folio} from './folio.mjs';
import {GARDENS,COATS,CHAPTERS,KEYS,SPEEDS,ARROWS,col,row,opposite} from './src/model/gardens.mjs';
import {config,today,Trail,DAILY,album,merge,total,record,coatFor,encode,decode} from './src/model/trail.mjs';
import {Pacer,gesture} from './src/model/pace.mjs';
import {meadow,portrait} from './src/view/meadow.mjs';
import {orchardAudio} from './src/audio/grove.mjs';

const id='snake-garden',title='Snake Garden';
const stack=(...nodes)=>{const n=el('div','cd-stack');n.append(...nodes);return n};
const line=(...nodes)=>{const n=el('div','cd-row');n.append(...nodes);return n};
const go=(text,fn)=>button(text,fn,'cd-primary');
const h=text=>el('h3','',text),p=text=>el('p','',text),note=text=>el('p','cd-note',text);
const medals=n=>'★'.repeat(n)+'☆'.repeat(3-n);
const pad=n=>String(n).padStart(2,'0');
const number=n=>n.toLocaleString('en');
const track=chapter=>['winding','picnic','picnic','winding','firefly','firefly'][chapter];
const controls=['Right','Down','Left','Up'];
const paceText=[
  'One move per tap. Take all the time you want.',
  'A gentle pace with room to turn.',
  'Steady arcade speed. Buffer two corners in a row.',
  'Fast from the first step. For practiced thumbs.'
];
const place=n=>String.fromCharCode(65+col(n))+(row(n)+1);

export function mount(host){
  const root=el('div','window-content snake-garden'),shell=el('div','ks-cd sg-shell');
  root.dataset.game=id;root.append(shell);
  const ctrl=new AbortController(),{signal}=ctrl,events={signal},store=journal(host,id);
  const audio=new Mixer(store),fx=orchardAudio(audio);
  const prefs=store.read('trail')||{},progress=album(store.read('harvest'));
  let coat=coatFor(prefs.coat,progress),guide=prefs.guide!==false,meter=prefs.meter===true;
  let pace=Number.isInteger(prefs.pace)&&SPEEDS[prefs.pace]?prefs.pace:1;
  const savePrefs=()=>store.write('trail',{coat,guide,meter,pace});
  const home=el('main','cd-home'),play=el('main','sg-play'),header=el('header','sg-bar');
  const stamp=el('div','sg-stamp'),chapter=el('span','cd-sub'),name=el('h2');
  stamp.append(chapter,name);
  const goal=el('div','sg-goal'),fruit=el('i','sg-fruit'),amount=el('strong');
  goal.append(fruit,amount);
  const score=el('strong','sg-score');
  header.append(stamp,goal,score);
  const tools=el('nav','sg-tools'),mute=tool('sound','Mute',()=>audio.toggle());
  const optionsBtn=tool('settings','Options',()=>options()),trophy=tool('trophy','Snake colors',()=>collection());
  const menu=tool('menu','Game menu',pauseMenu);
  tools.append(trophy,mute,optionsBtn,menu);
  const desk=el('div','sg-desk'),mounting=el('div','sg-mount');
  const side=el('aside','sg-side'),tips=el('div','sg-tips'),where=el('h3'),detail=el('p'),awards=el('b','sg-awards');
  tips.append(where,detail,awards);
  const dashboard=el('div','sg-dashboard');
  const block=(label,cls)=>{
    const b=el('div','sg-counter '+cls),value=el('b'),caption=el('span','',label);
    b.append(value,caption);dashboard.append(b);return {value,caption};
  };
  const moves=block('Steps','sg-moves'),stars=block('Stars','sg-stars'),combo=block('Chain','sg-combo'),length=block('Length','sg-length');
  const compactScore=block('Score','sg-mobile-score');
  const dial=el('div','sg-dial'),chain=el('div','sg-chain'),bar=el('div');
  chain.append(bar);
  const topic=el('span','sg-topic'),action=el('strong','sg-action'),status=el('div','sg-status');
  status.setAttribute('role','status');status.append(topic,action);
  const holder=el('div','sg-actions'),padBox=el('div','sg-pad'),extra=el('div','sg-extra');
  const keys=controls.map((label,i)=>{
    const key=button('',()=>{},'sg-key cd-quiet');
    const mark=icon('back');mark.style.transform='rotate('+((i+2)%4*90)+'deg)';
    key.append(mark);key.setAttribute('aria-label',label);key.title=label;key.dataset.dir=i;
    key.addEventListener('pointerdown',e=>{
      if(e.pointerType==='mouse'&&e.button!==0)return;
      e.preventDefault();padBox.focus({preventScroll:true});steer(i);
    },events);
    key.onclick=e=>{if(!e.detail&&!e.pointerType)steer(i)};
    key.addEventListener('contextmenu',e=>e.preventDefault(),events);
    return key;
  });
  const start=tool('play','Start',toggle);start.classList.add('sg-center');
  padBox.tabIndex=-1;padBox.setAttribute('role','group');padBox.setAttribute('aria-label','Direction pad');
  padBox.append(...keys,start);
  const undo=button('Rewind',rewind,'sg-undo'),more=tool('help','Field guide',()=>{freeze();help(pauseMenu)});
  const hint=el('span','sg-hint'),frameInfo=el('span','sg-meter');
  undo.setAttribute('aria-label','Rewind');
  // A fling on the board can suppress the next native click on a phone.
  // Handle a touch release inside the button and consume its follow-up click.
  for(const control of [undo,start,menu,more,mute]){
    control.addEventListener('touchend',e=>{
      if(!e.cancelable||control.disabled)return;
      e.preventDefault();
      for(const point of e.changedTouches){
        if(control.contains(document.elementFromPoint(point.clientX,point.clientY))){
          control.click();break;
        }
      }
    },{passive:false,signal});
  }
  extra.append(undo,more);holder.append(padBox,extra);
  dial.append(dashboard,chain);
  side.append(tips,dial,holder,hint);
  desk.append(mounting,side);
  play.append(header,desk,status,frameInfo);
  const toast=el('div','cd-toast');toast.hidden=true;toast.setAttribute('role','status');
  shell.append(home,play,tools,toast);
  const dialog=pane(shell);
  let game=null,onBoard=false,playing=false,disposed=false,clock=new Pacer();
  let frame=0,saveTimer=0,toastTimer=0,resultTimer=0,frames=0,fpsMark=0,rendered=0,drag=null;
  let oldStars=0,refreshText='',hintUntil=0,lastInfo='',nextSave=0;
  const board=meadow(mounting,signal,()=>{if(onBoard&&game&&!disposed)render(true)});
  const saves=folio({host,signal,dialog,title,game:'snakeGarden',serialize:()=>encode(game,progress,clock.fraction),
    prepare(text){const data=decode(text);return {commit(){restore(data)}}},
    canSave:()=>!!game,pause:freeze,afterLoad(){checkpoint();if(game.result)results();else pauseMenu()}});
  const live=()=>!disposed&&!signal.aborted&&saves.current();
  const active=()=>live()&&onBoard&&!dialog.visible&&!saves.busy&&game&&!game.result;
  const unbind=bindWindow(shell,signal,audio,suspend);
  function checkpoint(){
    clearTimeout(saveTimer);if(!live()||!game)return;
    store.write('quick',encode(game,progress,clock.fraction));
    nextSave=game.state.steps+4;
  }
  function change(immediate=false){
    saves.mark();
    if(immediate||game.state.steps>=nextSave)checkpoint();
    else{clearTimeout(saveTimer);saveTimer=setTimeout(checkpoint,280)}
  }
  function resumeData(){
    try{const text=store.read('quick');if(text)return decode(text)}catch{/* expired or malformed recovery */}
    return null;
  }
  function sync(){
    syncSound(shell,audio,mute);frameInfo.hidden=!meter;
    if(onBoard&&game){update();render(true)}
  }
  audio.onchange=sync;
  function show(on){
    onBoard=on;play.hidden=!on;home.hidden=on;
    menu.hidden=!on;optionsBtn.hidden=trophy.hidden=on;
    shell.classList.toggle('sg-live',on);
  }
  function freeze(){
    playing=false;drag=null;clock.stop();clearTimeout(resultTimer);
    cancelAnimationFrame(frame);frame=0;
    if(onBoard&&game){update();render(true)}
  }
  function suspend(){
    if(!live())return;
    const pending=onBoard&&!dialog.visible&&!saves.busy&&game;
    freeze();checkpoint();
    if(pending){if(game.result)results();else pauseMenu()}
  }
  function toastText(text){
    clearTimeout(toastTimer);toast.hidden=false;setText(toast,text);
    toastTimer=setTimeout(()=>toast.hidden=true,1380);
  }
  function first(){
    return GARDENS.find(g=>!progress.levels[g.index])||GARDENS[0];
  }
  function main(){
    if(!live())return;
    freeze();checkpoint();dialog.hide();show(false);toast.hidden=true;
    void audio.play('winding');
    const logo=el('div','sg-logo'),heading=el('h1');
    heading.append(el('span','','Snake'),el('span','','Garden'));
    logo.append(heading,el('strong','','Fig’s fruit trail'));
    const buttons=el('nav','cd-home-menu'),data=game?{game,fraction:clock.fraction,progress}:resumeData();
    if(data&&!data.game.result){
      buttons.append(go('Continue',()=>{restore(data);ready()}),button('Garden trail',()=>book()));
    }else buttons.append(go('Play trail',()=>fresh(config('tour',first().index,pace))),button('Gardens',()=>book()));
    buttons.append(button('More modes',()=>arcade()),button('How to play',()=>help()),button('Game files',()=>saves.show()));
    home.replaceChildren(logo,buttons);
    for(const b of buttons.children)b.setAttribute('aria-label',b.textContent);
    if(total(progress))home.append(el('div','cd-menu-hint','★ '+total(progress)+' / 54   ·   '+Object.keys(progress.levels).length+' of 18 gardens'));
    buttons.firstElementChild.focus({preventScroll:true});
  }
  function pacing(){
    const controls=line(),desc=note(paceText[pace]);
    controls.classList.add('sg-paces');
    for(const [i,speed] of SPEEDS.entries()){
      const b=button(speed,()=>{
        pace=i;savePrefs();setText(desc,paceText[i]);
        for(const child of controls.children)child.setAttribute('aria-pressed',String(child===b));
      });
      b.setAttribute('aria-pressed',String(i===pace));controls.append(b);
    }
    return stack(h('Pace for new games'),controls,desc);
  }
  function book(chapterIndex=first().chapter,back=onBoard?pauseMenu:dialog.hide){
    const [region,art]=CHAPTERS[chapterIndex],body=stack(),nav=line(),title=h(region);
    nav.classList.add('sg-nav');
    nav.append(tool('back','Previous garden',()=>book((chapterIndex+5)%6,back)),title,tool('back','Next garden',()=>book((chapterIndex+1)%6,back)));
    const view=el('img','sg-view');view.alt=region;view.src=imageURL(art);
    body.append(nav,view);
    for(const level of GARDENS.filter(g=>g.chapter===chapterIndex)){
      const rec=progress.levels[level.index];
      const b=button('',()=>fresh(config('tour',level.index,pace)),'sg-level');
      const n=el('span');
      n.append(el('b','',level.name),el('span','',level.goal+' fruit   ·   Par '+level.par+(rec?'   ·   Best '+rec.steps:'')));
      b.append(el('strong','',pad(level.index+1)),n,el('i','',medals(rec?.medals||0)));
      b.setAttribute('aria-label',level.name);body.append(b);
    }
    body.append(pacing());
    dialog.show('Garden '+(chapterIndex+1)+' / 6',body,back);
  }
  function arcade(back=onBoard?pauseMenu:dialog.hide){
    const daily=today(),body=stack(pacing());
    for(const [i,label] of ['Classic endless','Open borders'].entries()){
      const kind=i?'wrap':'classic';
      const top=Math.max(...[0,1,2,3].map(s=>progress.high[kind+s]||0));
      body.append(button(label,()=>fresh(config(kind,0,pace,randomSeed()))),
        note((i?'Cross any edge and come back on the other side.':'Keep growing on an empty field. The pace picks up every five fruit.')+(top?'   Record '+number(top):'')));
    }
    body.append(go('Daily harvest',()=>fresh(config('daily',0,2,daily))),
      note('One shared garden and seed per UTC day. Score as much as you can in '+DAILY+' steps at Classic pace.'+(progress.day?.seed===daily?'   Best today '+number(progress.day.score):'')));
    dialog.show('More modes',body,back);
  }
  const randomSeed=()=>Math.floor(Math.random()*4294967294)+1;
  function collection(back=onBoard?pauseMenu:dialog.hide){
    const score=total(progress),body=stack(h('★ '+score+' / 54'),note('Earn trail stars to unlock colors. Every snake plays the same way.'));
    const grid=el('div','sg-coats');
    for(const [i,[label,cost]] of COATS.entries()){
      const b=button('',()=>{
        coat=i;savePrefs();fx.turn();
        if(onBoard)render(true);collection(back);dialog.panel.querySelector('[aria-pressed=true]')?.focus();
      },'sg-coat');
      const face=el('canvas');face.setAttribute('aria-hidden','true');
      portrait(face,i);
      b.append(face,el('span','',label),el('small','',score<cost?cost+' ★':coat===i?'Selected':'Choose'));
      b.disabled=score<cost;b.setAttribute('aria-pressed',String(coat===i));
      grid.append(b);
    }
    body.append(grid);
    dialog.show('Snake colors',body,back);
  }
  function options(back=onBoard?pauseMenu:dialog.hide){
    const body=stack(soundPanel(audio),check('Show next turn',guide,v=>{guide=v;savePrefs();sync()}),
      check('Frame rate',meter,v=>{meter=v;savePrefs();sync()}),pacing());
    if(onBoard&&!game.daily)body.append(button('Restart at selected pace',()=>fresh({...game.config,pace})));
    dialog.show('Options',body,back);
  }
  function help(back=onBoard?pauseMenu:dialog.hide){
    const body=stack(h('Guide Fig through six gardens'),
      p('Swipe anywhere on the board, tap the direction pad, or use the arrow keys or WASD. You can queue two turns. Keep clear of walls, stones and your own tail.'),
      p('Eat the fruit, then slide into the open arch. The gold key unlocks red gates. The two violet tunnels are connected. Teal arrows turn you and turquoise edges wrap around.'),
      h('Earn three stars'),p('Finish the garden, pick up both gold stars and meet the step target. Grab another fruit within 18 steps to build a chain. A blue hourglass slows time and doubles points for 24 steps.'),
      h('Take your time'),p('Step pace moves one square per tap. Rewind backs up eight moves, twice per garden. Use Ctrl+Z or U. Pause with Space or Escape.'),
      note('Quick resume uses '+store.location.toLowerCase()+'. Use Game files for a separate copy of the trail and records.'));
    if(!onBoard)body.append(go('Try Step pace',()=>fresh(config('tour',0,0))));
    dialog.show('Field guide',body,back);
  }
  function render(force=false,now=performance.now()){
    if(!onBoard||!game||disposed)return;
    if(!force&&now-rendered<(audio.options.reduced?80:playing&&game.stepMs?12:40))return;
    rendered=now;
    board.paint(game,now,playing,coat,{...audio.options,guide});
  }
  function update(){
    if(!game||!onBoard)return;
    const s=game.state,g=game.garden,c=game.config,win=game.result==='won';
    const unlocked=game.open;
    const comboScale=s.last<0||s.combo===0?0:Math.max(0,(19-s.steps+s.last)/19);
    bar.style.transform='scaleX('+comboScale+')';
    setText(amount,game.primary);goal.classList.toggle('sg-open',unlocked);
    const picture=game.classic?s.eaten%6:g.chapter;
    fruit.style.backgroundPosition=(picture%3)*50+'% '+Math.floor(picture/3)*100+'%';
    setText(score,number(s.score));setText(compactScore.value,number(s.score));
    setText(moves.value,s.steps+(game.tour?' / '+g.par:''));
    setText(moves.caption,game.tour?'Steps / Par':'Steps');
    setText(stars.value,game.classic?number(progress.high[c.mode+c.pace]||0):game.collected+' / 2');
    setText(stars.caption,game.classic?'Best':'Gold stars');
    setText(combo.value,game.classic?s.eaten:'×'+game.multiplier);
    setText(combo.caption,game.classic?'Eaten':'Chain');
    setText(length.value,s.snake.length);
    setText(awards,game.tour?(progress.levels[c.index]?'Best   '+medals(progress.levels[c.index].medals):'Earn a star for each goal'):game.daily?'Today’s best   '+(progress.day?.seed===c.seed?progress.day.score:0):'Best   '+(progress.high[c.mode+c.pace]||0));
    const prompt=!playing?game.result?(win?'Harvest complete':game.impact.cause):!c.pace?'Tap an arrow for one step':'Swipe or choose a direction':
      unlocked?'Enter the glowing arch':!s.key&&s.eaten===g.goal?'Pick up the golden key':
      !s.key?'Find the key':s.slow?'Slow time   ·   '+s.slow+' moves':
      s.clock!==-1?'Hourglass   ·   Double points':game.daily?'Gather fruit and stars':game.classic?'Keep growing':
      s.stars.length?'Find both gold stars':'Both stars collected!';
    const text=playing&&performance.now()<hintUntil?refreshText:prompt;
    setText(action,text);
    setText(topic,game.tour?'★ '+game.collected+'/2    ·    '+s.steps+'/'+g.par+' steps':game.daily?s.eaten+' fruit':'Length '+s.snake.length);
    setText(detail,unlocked?'The arch is glowing. Head for '+place(g.exit)+'.':g.hint);
    setText(hint,game.daily?'Classic   ·   No rewinds':SPEEDS[c.pace]+(game.tour?'   ·   '+game.credit+' rewinds':'   ·   '+(g.wrap?'Wrap':'Walls')));
    const mode=playing?(game.stepMs?'Pause':'Forward'):s.steps?'Resume':'Start';
    if(start.title!==mode){
      start.title=mode;start.setAttribute('aria-label',mode);
      start.replaceChildren(icon(mode==='Pause'?'pause':'play'));
    }
    for(let i=0;i<4;i++){
      const b=keys[i];
      b.classList.toggle('sg-aim',game.heading===i);
      b.classList.toggle('sg-buffer',game.queue.length===2&&game.queue[1]===i);
    }
    undo.hidden=!game.tour;undo.disabled=!game.canUndo;
    const info=[game.primary,game.head,s.dir,game.heading,...s.fruit,...s.stars,s.key].join();
    if(lastInfo!==info){
      lastInfo=info;
      const statusText='Head '+place(game.head)+' moving '+controls[game.heading]+'. '+game.primary+
        (s.fruit.length?'. Fruit at '+s.fruit.map(place).join(', '):'')+
        (s.stars.length?'. Stars at '+s.stars.map(place).join(', '):'')+
        (!s.key?'. Key at '+place(g.key):'')+(game.tour?'. Arch at '+place(g.exit):'');
      board.field.setAttribute('aria-label',statusText);
    }
  }
  function stage(){
    show(true);toast.hidden=true;dialog.hide();board.reset();board.measure();
    const c=game.config,g=game.garden,[region,art]=CHAPTERS[g.chapter];
    play.style.backgroundImage='url("'+imageURL(art)+'")';
    const title=game.tour?'Trail '+pad(c.index+1)+' / 18':game.daily?'Daily · '+String(c.seed).slice(4,6)+'/'+String(c.seed).slice(6)+' UTC':SPEEDS[c.pace];
    setText(chapter,title);setText(name,g.name);setText(where,game.classic?'Endless':region);
    shell.classList.toggle('sg-tour',game.tour);
    void audio.play(track(g.chapter));hintUntil=0;lastInfo='';oldStars=total(progress);
    update();render(true);
  }
  function restore(data){
    freeze();game=data.game;clock=new Pacer(data.fraction);
    merge(progress,data.progress);store.write('harvest',progress);
    stage();
  }
  function fresh(c){
    if(!live()||saves.busy)return;
    freeze();saves.detach();game=new Trail(c);clock=new Pacer();stage();checkpoint();ready();
  }
  function ready(){
    freeze();dialog.hide();hintUntil=0;
    if(game.result){results();return}
    padBox.focus({preventScroll:true});update();render(true);
    frame=requestAnimationFrame(tick);
  }
  function begin(){
    if(!active()||playing)return;
    audio.unlock();playing=true;padBox.focus({preventScroll:true});
    const now=performance.now();clock.start(now);fpsMark=now;frames=0;change();update();
    if(!frame)frame=requestAnimationFrame(tick);
  }
  function toggle(){
    if(!active())return;
    if(playing&&game.stepMs){pauseMenu();return}
    if(!playing)begin();
    if(!game.stepMs)move();
  }
  function steer(direction){
    if(!active())return;
    const prior=game.queue.at(-1)??game.forced??game.state.dir;
    if(opposite(prior,direction)&&game.forced===null)return;
    if(!playing)begin();
    if(!game.stepMs){
      if(game.forced===null)game.turn(direction);
      move();return;
    }
    if(game.turn(direction)){
      fx.turn();change();update();render(true);
    }
  }
  function move(){
    if(!playing||!game||game.result)return;
    const prior=[...game.state.snake],now=performance.now();
    const event=game.next();
    fx.step(event);board.motion(prior,event,now,audio.options.reduced);
    const message=event.key?'Gate open   +150':event.star?'Gold star   +250':event.slow?'Double points!':
      event.grows?'+'+event.points+(game.state.combo>1&&!game.classic?'   ·   '+game.state.combo+' chain':''):event.entry!==event.cell?'Tunnel!':'';
    if(message){hintUntil=now+875;refreshText=message}
    if(game.result){
      freeze();
      if(game.result==='won')fx.win();
      record(progress,game);store.write('harvest',progress);
      change(true);update();render(true);
      resultTimer=setTimeout(()=>{if(live()&&onBoard&&!dialog.visible)results()},audio.options.reduced?40:365);
    }else{
      change(!!message);update();render(true);
    }
  }
  function tick(now){
    frame=0;
    if(!active())return;
    if(playing&&game.stepMs&&!clock.tick(now,game,move)){pauseMenu();return}
    if(!active())return;
    if(hintUntil&&performance.now()>hintUntil){hintUntil=0;update()}
    render(false,now);
    if(playing&&meter){
      frames++;
      if(now-fpsMark>=950){
        setText(frameInfo,Math.round(1000*frames/(now-fpsMark))+' fps   ·   '+(game.stepMs?game.stepMs+' ms / step':'Manual'));
        frames=0;fpsMark=now;
      }
    }
    frame=requestAnimationFrame(tick);
  }
  function rewind(){
    if(!live()||!game?.canUndo||saves.busy)return;
    freeze();game.undo();clock=new Pacer();board.reset();change(true);
    fx.back();ready();toastText('Rewound   ·   Choose a direction');
  }
  function resume(){
    if(!live()||!game||saves.busy)return;
    dialog.hide();
    // Wait for an intentional direction after returning from a dialog.
    // This keeps a short saved tick from consuming the player's turn.
    ready();
  }
  function pauseMenu(){
    if(!live()||!game)return;
    freeze();checkpoint();
    if(game.result){results();return}
    const body=stack(h(game.garden.name),note(game.primary+'   ·   '+number(game.state.score)+' points   ·   '+SPEEDS[game.config.pace]+' pace'),
      go('Resume',resume));
    if(game.tour)body.append(line(button('Restart',()=>fresh(game.config)),button('Gardens',()=>book(game.garden.chapter))));
    else body.append(line(button('Restart',()=>fresh(game.config)),button('More modes',()=>arcade())));
    body.append(line(button('Options',()=>options()),button('Snake colors',()=>collection())),
      line(button('Field guide',()=>help()),button('Game files',()=>saves.show(pauseMenu))),
      button('Main menu',main));
    dialog.show('Paused',body,resume);
  }
  function results(){
    if(!live()||!game?.result)return;
    freeze();
    const s=game.state,g=game.garden,won=game.result==='won',full=Object.keys(progress.levels).length===18;
    const title=won?game.daily?'Day complete':game.classic?'A full garden!':full&&g.index===17?'The royal harvest':'Garden clear!':game.tour?'A little bump':'Run finished';
    const body=stack(h(g.name),note(number(s.score)+' points   ·   '+s.eaten+' fruit   ·   '+s.steps+' steps'));
    if(won&&game.tour){
      const awards=h(medals(game.medals));awards.classList.add('sg-win');body.append(awards);
      const list=el('div','sg-checks');
      for(const [earned,label] of [[true,'Reach the arch'],[game.collected===2,'Both gold stars'],[s.steps<=g.par,'At most '+g.par+' steps']]){
        list.append(el('b','',earned?'★':'☆'),el('span','',label));
      }
      body.append(list);
      const next=COATS.find(([n,cost])=>cost>oldStars&&cost<=total(progress));
      if(next)body.append(button('New color   ·   '+next[0],()=>collection(results)));
      if(g.index!==17)body.append(go('Next garden',()=>fresh(config('tour',g.index+1,game.config.pace))));
      else if(!full)body.append(go('Visit '+first().name,()=>fresh(config('tour',first().index,game.config.pace))));
      else body.append(h('18 gardens   ·   '+total(progress)+' / 54 ★'),go('Snake colors',()=>collection(results)));
    }else{
      if(!won)body.append(p(game.impact.cause+' at step '+(s.steps+1)+'.'));
      if(game.canUndo)body.append(go('Rewind',rewind),note('Go back up to eight moves and choose a new direction.'));
      if(!game.tour)body.append(h('Best   '+number(game.daily?progress.day?.score||0:progress.high[game.config.mode+game.config.pace]||0)));
    }
    const retry=()=>fresh(game.config);
    body.append(line(!won&&!game.canUndo?go('Try again',retry):button('Play again',retry),
      game.tour?button('Gardens',()=>book(g.chapter,results)):button('More modes',()=>arcade(results))));
    body.append(line(button('Game files',()=>saves.show(results)),button('Main menu',main)));
    dialog.show(title,body,main);
  }
  const field=board.field;
  field.addEventListener('pointerdown',e=>{
    if(!active()||drag||e.button!==0)return;
    e.preventDefault();padBox.focus({preventScroll:true});
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,size:field.clientWidth};
    try{field.setPointerCapture(e.pointerId)}catch{/* no active pointer */}
  },events);
  function swipe(e){
    if(!drag||e.pointerId!==drag.id||!active())return;
    const d=gesture(e.clientX-drag.x,e.clientY-drag.y,drag.size);
    if(d===null)return;
    drag.x=e.clientX;drag.y=e.clientY;
    if(d!==drag.last||game.stepMs){drag.last=d;steer(d)}
  }
  field.addEventListener('pointermove',swipe,events);
  for(const kind of ['pointerup','pointercancel','lostpointercapture']){
    field.addEventListener(kind,e=>{if(drag?.id!==e.pointerId)return;if(kind==='pointerup')swipe(e);drag=null},events);
  }
  field.addEventListener('contextmenu',e=>e.preventDefault(),events);
  shell.addEventListener('keydown',e=>{
    if(!live()||!onBoard||dialog.visible||e.altKey||e.defaultPrevented)return;
    const letter=e.key.toLowerCase(),d=KEYS.includes(e.key)?KEYS.indexOf(e.key):['d','s','a','w'].indexOf(letter);
    if((e.ctrlKey||e.metaKey)&&letter!=='z')return;
    if((e.ctrlKey||e.metaKey)&&letter==='z'||letter==='u'){if(!e.repeat)rewind()}
    else if(e.key==='Escape'||letter==='p'){if(!e.repeat)pauseMenu()}
    else if(e.code==='Space'&&!e.target.closest('button')){
      if(!e.repeat){if(playing)pauseMenu();else toggle()}
    }else if(d>=0){if(!e.repeat)steer(d)}
    else return;
    e.stopPropagation();e.preventDefault();
  },events);
  function dispose(){
    if(disposed)return;
    checkpoint();freeze();disposed=true;
    clearTimeout(toastTimer);clearTimeout(saveTimer);clearTimeout(resultTimer);
    board.dispose();saves.dispose();unbind();ctrl.abort();root.replaceChildren();
  }
  host.signal?.addEventListener('abort',dispose,{once:true,signal});
  sync();main();
  const readyPromise=saves.launch?saves.load():Promise.resolve();
  return {element:root,ready:readyPromise,dispose};
}
