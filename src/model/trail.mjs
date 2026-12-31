import {AREA,GARDENS,COATS,col,row,at,opposite,tunnel,crossing,blank,TICKS} from './gardens.mjs';

export const DAILY=150;
const MAX=0xffffffff;
const int=(v,min=0,max=MAX)=>Number.isInteger(v)&&v>=min&&v<=max;
const bool=v=>typeof v==='boolean';
const coord=v=>int(v,0,AREA-1);
const valid=(v)=>{if(!v)throw Error('Invalid Snake Garden checkpoint.')};
const cells=v=>Array.isArray(v)&&v.length<=AREA&&v.every(coord)&&new Set(v).size===v.length;
const seed=n=>Math.imul(n^0x79e2709b,0x45d9f3b)>>>0||1;
const opening=[at(5,8),at(4,8),at(3,8),at(2,8)];
export const today=()=>Number(new Date().toISOString().slice(0,10).replaceAll('-',''));
const dailyBoards=[0,1,2,4,7,9,10,12,13,16];
function gardenOf(c){
  if(c.mode==='tour')return GARDENS[c.index];
  if(c.mode==='daily'){
    const board=GARDENS[dailyBoards[seed(c.seed)%dailyBoards.length]];
    return {...board,name:'Daily harvest',hint:'Collect as much as you can in 150 steps.',key:-1,gate:[],exit:-1,goal:DAILY};
  }
  return blank(c.mode==='wrap');
}
export function config(mode='tour',index=0,pace=1,salt=today()){
  return {mode,index:mode==='tour'?index:0,pace:mode==='daily'?2:pace,
    seed:mode==='tour'?seed(index+245):salt};
}
function checkConfig(obj){
  valid(obj&&['tour','daily','classic','wrap'].includes(obj.mode)&&int(obj.seed,1)&&int(obj.index,0,GARDENS.length-1)&&int(obj.pace,0,3));
  const c=config(obj.mode,obj.index,obj.pace,obj.seed);
  valid(c.index===obj.index&&c.seed===obj.seed&&c.pace===obj.pace);
  return c;
}
export const distance=(a,b)=>Math.abs(col(a)-col(b))+Math.abs(row(a)-row(b));

export class Trail{
  constructor(input=config()){
    this.config=checkConfig(input);this.garden=gardenOf(this.config);
    this.tour=this.config.mode==='tour';this.daily=this.config.mode==='daily';
    this.classic=!this.tour&&!this.daily;
    const g=this.garden;
    this.stone=new Set(g.rocks);
    this.reserved=new Set([...g.rocks,...g.stars,...g.tunnels,...g.gate,g.key,g.exit,...Object.keys(g.arrows).map(Number)]);
    this.queue=[];this.spool=[];this.credit=this.tour?2:0;
    this.state={
      snake:[...opening],dir:0,steps:0,eaten:0,stars:[...g.stars],score:0,combo:0,longest:0,
      last:-1,key:g.key===-1,slow:0,clock:-1,age:0,fruit:[],rng:this.config.seed
    };
    this.result='';this.impact=null;
    if(this.tour&&!this.reserved.has(at(8,8)))this.state.fruit.push(at(8,8));
    this.plant();
  }
  get stepMs(){
    const {pace}=this.config;
    if(!pace)return 0;
    const s=this.state;
    const boost=this.classic?Math.min(.37,Math.floor(s.eaten/5)*.047):this.tour?this.garden.chapter*.022:0;
    return Math.round(TICKS[pace]*(s.slow?1.48:1)*(1-boost));
  }
  get open(){return this.tour&&this.state.key&&this.state.eaten===this.garden.goal}
  get collected(){return this.garden.stars.length-this.state.stars.length}
  get medals(){
    if(!this.tour||this.result!=='won')return 0;
    return 1+Number(this.collected===2)+Number(this.state.steps<=this.garden.par);
  }
  get canUndo(){return this.credit>0&&this.spool.length>0&&this.result!=='won'}
  get head(){return this.state.snake[0]}
  get forced(){
    const next=this.garden.arrows[this.head];
    return next===undefined||opposite(next,this.state.dir)?null:next;
  }
  get heading(){return this.forced??this.queue[0]??this.state.dir}
  get multiplier(){
    const s=this.state;
    return Math.max(1,Math.min(4,s.combo))*(s.slow?2:1);
  }
  get primary(){
    const s=this.state;
    if(this.daily)return (DAILY-s.steps)+' steps left';
    if(!this.tour)return s.snake.length+' long';
    if(this.open)return 'Find the arch';
    if(s.eaten===this.garden.goal)return 'Take the key';
    return s.eaten+' / '+this.garden.goal+' fruit';
  }
  random(n){
    const s=this.state;
    let x=s.rng;
    x^=x<<13;x^=x>>>17;x^=x<<5;
    s.rng=x>>>0;
    return Math.floor((s.rng/4294967296)*n);
  }
  slot(minDistance=3){
    const s=this.state,blocked=new Set([...s.snake,...this.reserved,...s.fruit,s.clock]);
    const all=[],far=[];
    for(let p=0;p<AREA;p++)if(!blocked.has(p)){
      all.push(p);
      if(distance(p,this.head)>=minDistance&&s.fruit.every(f=>distance(p,f)>4))far.push(p);
    }
    const choices=far.length?far:all;
    return choices.length?choices[this.random(choices.length)]:-1;
  }
  plant(){
    const s=this.state;
    const count=this.classic?Number(s.snake.length<AREA):this.daily?3:Math.min(2,this.garden.goal-s.eaten);
    while(s.fruit.length<count){
      const p=this.slot();if(p<0)break;
      s.fruit.push(p);
    }
  }
  // The second buffered turn is relative to the first. A turn already
  // accepted for this cell cannot be reversed into the snake's neck.
  turn(dir){
    if(this.result||!int(dir,0,3)||this.queue.length>=2)return false;
    const prior=this.queue.at(-1)??this.forced??this.state.dir;
    if(opposite(prior,dir)||prior===dir)return false;
    this.queue.push(dir);
    return true;
  }
  // Tests, the optional hint and the renderer use the same collision model.
  peek(dir=this.heading,body=this.state.snake){
    const g=this.garden,s=this.state;
    const entry=crossing(body[0],dir,g.wrap),cell=tunnel(g,entry);
    const grows=s.fruit.includes(cell);
    let cause='';
    if(entry<0)cause='Garden wall';
    else if(this.stone.has(cell))cause='Mossy stone';
    else if(!s.key&&g.gate.includes(cell))cause='Locked gate';
    else{
      const occupied=x=>{const i=body.indexOf(x);return i>=0&&(grows||i!==body.length-1)};
      if(occupied(entry)||occupied(cell))cause='Your tail';
    }
    return {entry,cell,dir,cause,grows};
  }
  next(){
    if(this.result)return null;
    const s=this.state,g=this.garden;
    const forced=this.forced;
    // A forced step does not consume the next turn the player buffered.
    let dir=forced??this.queue.shift()??s.dir;
    if(opposite(s.dir,dir))dir=s.dir;
    const event=this.peek(dir);
    if(this.tour){
      this.spool.push({state:this.snapshot(),dir});
      if(this.spool.length>12)this.spool.shift();
    }
    if(event.cause){
      this.impact=event;this.result='lost';this.queue=[];
      return event;
    }
    const {cell,grows}=event;
    event.from=this.head;
    s.dir=dir;s.steps++;
    if(s.slow)s.slow--;
    if(s.clock>=0&&++s.age>50){s.clock=-1;s.age=0}
    if(s.last<0||s.steps-s.last>18)s.combo=0;
    if(!grows)s.snake.pop();
    s.snake.unshift(cell);
    if(cell===g.key&&!s.key){s.key=true;event.key=true;s.score+=150}
    if(s.stars.includes(cell)){
      s.stars.splice(s.stars.indexOf(cell),1);s.score+=250;event.star=true;
    }
    if(cell===s.clock){
      s.slow=24;s.clock=-1;s.age=0;event.slow=true;s.score+=75;
    }
    if(grows){
      s.fruit.splice(s.fruit.indexOf(cell),1);s.eaten++;
      s.combo++;s.longest=Math.max(s.longest,s.combo);s.last=s.steps;
      event.points=100*(this.classic?1:this.multiplier);s.score+=event.points;
      this.plant();
      if(!this.classic&&s.eaten%3===2&&s.clock<0&&(this.daily||g.goal-s.eaten>=1)){
        s.clock=this.slot(4);s.age=0;
      }
    }
    if(this.tour&&this.open&&cell===g.exit){
      this.result='won';s.score+=Math.max(0,g.par+40-s.steps)*5;
    }else if((this.daily&&s.steps===DAILY)||(this.classic&&s.snake.length===AREA)){
      this.result='won';
    }
    if(this.result)this.queue=[];
    else if(this.forced!==null){
      // Re-evaluate pending corners relative to an arrow we just landed on.
      for(const d of this.queue.splice(0))this.turn(d);
    }
    return event;
  }
  undo(){
    if(!this.canUndo)return false;
    const index=Math.max(0,this.spool.length-8);
    this.state=this.spool[index].state;
    this.spool.length=index;this.queue=[];this.credit--;this.impact=null;this.result='';
    return true;
  }
  snapshot(){const s=this.state;return {...s,snake:[...s.snake],stars:[...s.stars],fruit:[...s.fruit]}}
  // Store a bounded base position and at most 12 subsequent moves. This
  // preserves rewinds and resumed collision checks without an unbounded log.
  pack(fraction=0){
    return {config:this.config,credit:this.credit,base:this.spool[0]?.state||this.snapshot(),
      steps:this.spool.map(frame=>frame.dir),queue:this.queue.slice(),fraction,
      failed:this.impact&&!this.tour?this.impact.dir:null,result:this.result};
  }
  restore(data){
    const s=data,g=this.garden;
    valid(s&&cells(s.snake)&&s.snake.length>=4&&int(s.eaten,0,g.goal)&&s.snake.length===4+s.eaten);
    valid(int(s.dir,0,3)&&int(s.steps,0,Number.MAX_SAFE_INTEGER)&&int(s.rng,1)&&int(s.score,0,1e8));
    valid(s.steps>=s.eaten&&(!this.daily||s.steps<=DAILY)&&int(s.last,-1,s.steps)&&int(s.combo,0,s.eaten)&&
      int(s.longest,s.combo,s.eaten)&&((s.eaten===0&&s.last===-1)||(s.eaten>0&&s.last>=1)));
    valid(cells(s.stars)&&s.stars.every(c=>g.stars.includes(c))&&bool(s.key)&&(g.key>=0||s.key));
    valid(int(s.slow,0,24)&&int(s.age,0,50)&&(s.clock===-1?s.age===0:coord(s.clock))&&(!this.classic||(s.clock===-1&&!s.slow)));
    valid(cells(s.fruit)&&s.fruit.length===(this.classic?Number(s.snake.length<AREA):this.daily?3:Math.min(2,g.goal-s.eaten)));
    const body=new Set(s.snake);
    valid(s.snake.every(p=>!this.stone.has(p)&&(s.key||!g.gate.includes(p))));
    valid(!s.stars.some(p=>body.has(p))&&(s.key||!body.has(g.key)));
    for(const p of [...s.fruit,...(s.clock===-1?[]:[s.clock])])valid(!body.has(p)&&!this.reserved.has(p));
    valid(!s.fruit.includes(s.clock));
    for(let i=1;i<s.snake.length;i++){
      const matches=d=>tunnel(g,crossing(s.snake[i],d,g.wrap))===s.snake[i-1];
      valid(i===1?matches(s.dir):[0,1,2,3].some(matches));
    }
    const clean={};
    for(const k of Object.keys(this.state))clean[k]=Array.isArray(s[k])?[...s[k]]:s[k];
    this.state=clean;
    this.result=(this.daily&&s.steps===DAILY)||(this.classic&&s.snake.length===AREA)||(this.open&&this.head===g.exit)?'won':'';
  }
  static load(data){
    valid(data&&Array.isArray(data.steps)&&data.steps.length<=12&&Array.isArray(data.queue)&&data.queue.length<=2);
    const game=new Trail(checkConfig(data.config));
    valid(Number.isFinite(data.fraction)&&data.fraction>=0&&data.fraction<1&&int(data.credit,0,game.tour?2:0));
    valid(game.tour?data.failed===null:data.steps.length===0);
    game.credit=data.credit;game.restore(data.base);
    for(const dir of [...data.steps,...(data.failed===null?[]:[data.failed])]){
      valid(!game.result&&int(dir,0,3)&&!opposite(dir,game.state.dir)&&(game.forced===null||game.forced===dir));
      game.queue=game.forced===null?[dir]:[];game.next();
    }
    valid(data.result===game.result&&(!game.result||!data.queue.length)&&
      (data.failed===null||game.result==='lost'));
    for(const dir of data.queue)valid(game.turn(dir));
    return game;
  }
}

export function album(raw){
  const best={};
  for(const [i,g] of GARDENS.entries()){
    const b=raw?.levels?.[i];
    if(b&&int(b.medals,1,3)&&int(b.score,0,100000)&&int(b.steps,g.goal,Number.MAX_SAFE_INTEGER))
      best[i]={medals:b.medals,score:b.score,steps:b.steps};
  }
  const high={};
  for(const mode of ['wrap','classic'])for(let i=0;i<4;i++){
    const k=mode+i;
    if(int(raw?.high?.[k],0,100000))high[k]=raw.high[k];
  }
  const day=raw?.day;
  return {levels:best,high,day:day&&int(day.seed,1)&&int(day.score,0,1e6)?{seed:day.seed,score:day.score}:null};
}
export const total=a=>Object.values(a.levels).reduce((t,r)=>t+r.medals,0);
export function merge(a,other){
  const b=album(other);
  for(const [i,s] of Object.entries(b.levels)){
    const prev=a.levels[i];
    a.levels[i]=prev?{medals:Math.max(s.medals,prev.medals),score:Math.max(s.score,prev.score),steps:Math.min(s.steps,prev.steps)}:s;
  }
  for(const [i,n] of Object.entries(b.high))a.high[i]=Math.max(n,a.high[i]||0);
  if(b.day&&(!a.day||b.day.seed>a.day.seed||(b.day.seed===a.day.seed&&b.day.score>a.day.score)))a.day=b.day;
}
export function record(a,game){
  if(!game.result)return;
  const s=game.state,c=game.config;
  if(game.daily)merge(a,{day:{seed:c.seed,score:s.score}});
  else if(game.classic)merge(a,{high:{[c.mode+c.pace]:s.score}});
  else if(game.result==='won')merge(a,{levels:{[c.index]:{medals:game.medals,score:s.score,steps:s.steps}}});
}
export const coatFor=(index,a)=>int(index,0,COATS.length-1)&&COATS[index][1]<=total(a)?index:0;
export function encode(game,progress,fraction){
  return JSON.stringify({format:'snake-garden/1',position:game.pack(fraction),progress:album(progress)});
}
export function decode(text){
  valid(typeof text==='string'&&text.length<=60000);
  let obj;try{obj=JSON.parse(text)}catch{valid(false)}
  valid(obj?.format==='snake-garden/1'&&obj.progress?.levels&&obj.progress.high);
  const game=Trail.load(obj.position);
  return {game,progress:album(obj.progress),fraction:obj.position.fraction};
}
