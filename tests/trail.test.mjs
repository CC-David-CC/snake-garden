import test from 'node:test';
import assert from 'node:assert/strict';
import {AREA,WIDTH,GARDENS,TICKS,COATS,at,crossing,tunnel} from '../src/model/gardens.mjs';
import {Trail,config,decode,encode,album,merge,record,total,coatFor,DAILY,today} from '../src/model/trail.mjs';
import {Pacer,gesture} from '../src/model/pace.mjs';

// A playable route for each garden. A digit is one right, down, left or up
// step. These exercise the same queue and movement logic as the direction pad.
const routes=[
  '000122223333300000000111111110333333333',
  '00000033222222111211122333333333333000000001110001111111111',
  '0003222222223303000001112222221000011110000000001110033333333333333211222332212222222',
  '11112300003330000333330011111112221010332333333333211111222222333321210100001000003333',
  '0000000110333333333322222222221112111030012111111122221103000322',
  '11112210000000010303333222223333330003222222222300001111111111112122223000033333033322230000000000',
  '00011112222112333332333333300001233333033332211111111001101222221103000333333330',
  '0003222222333333300000012222210003000101110000012211111211222222232222',
  '0001111122222230333303321111112223333003223300333000000011100011011111100332333333333301111111112',
  '00012222223233333300001222211111111111030000000003222223332222333333330110000000000',
  '0001222100111000003033232223333330322111122222233303000000000000111112',
  '11100333032222233233321111100003301211111112222222223333330030332333222222322222111103300000',
  '0001122211111111000000000000001110110001110000000111210111100122223',
  '1121223300322100010003300000000110032233232232233222100111000300333323',
  '0003323233000003333333301103001110012223322212221112211112212222111111001110033332',
  '00012222221111110000330100000033333333333322222222211112221111111110003333333333300000011100033',
  '0001222222330003333000011100001033233323330333333332111111011111230010332222112322222110001',
  '000300030333033222222211111233222211110300000111100000333333333332233223333333322222221'
];

const play=(game,dir)=>{game.turn(+dir);return game.next()};
const reopen=game=>decode(encode(game,album(),.125)).game;
const restored=(game)=>{
  const copy=reopen(game);
  assert.deepEqual(copy.state,game.state);
  assert.deepEqual(copy.queue,game.queue);
  assert.deepEqual(copy.impact,game.impact);
  assert.deepEqual(copy.pack(),game.pack());
  return copy;
};
for(const g of GARDENS)test(`Garden ${g.index+1} • ${g.name} • three stars across repeated saves`,()=>{
  let game=new Trail(config('tour',g.index));
  const events=[];
  for(const d of routes[g.index]){
    assert.equal(game.result,'');
    const event=play(game,d);
    assert.equal(event.cause,'');
    events.push(event);
    assert.ok(game.spool.length<=12);
    assert.equal(game.state.snake.length,4+game.state.eaten);
    assert.equal(new Set(game.state.snake).size,game.state.snake.length);
    assert.ok(game.state.fruit.every(c=>!game.reserved.has(c)&&!game.state.snake.includes(c)));
    game=restored(game);
  }
  assert.equal(game.result,'won');
  assert.equal(game.next(),null);
  assert.equal(game.medals,3);
  assert.equal(game.head,g.exit);
  assert.equal(game.state.eaten,g.goal);
  assert.equal(game.state.key,true);
  assert.equal(game.canUndo,false);
  assert.equal(events.filter(e=>e.star).length,2);
  assert.equal(events.filter(e=>e.key).length,Number(g.key>=0));
  if(g.index===6)assert.ok(events.some(e=>e.cell!==e.entry));
});

test('Full album, best-only merge and color unlock thresholds',()=>{
  const all=album();
  for(const c of COATS.keys())assert.equal(coatFor(c,all),0);
  for(const g of GARDENS){
    const game=new Trail(config('tour',g.index));
    for(const d of routes[g.index])play(game,d);
    record(all,game);
    assert.equal(total(all),(g.index+1)*3);
    for(const [i,[,cost]] of COATS.entries())assert.equal(coatFor(i,all),cost>total(all)?0:i);
  }
  const old=structuredClone(all);
  merge(all,{levels:{0:{medals:1,steps:401,score:0}},day:{seed:3,score:123}});
  assert.deepEqual(all.levels,old.levels);
  assert.equal(total(all),54);
  merge(all,{day:{seed:2,score:999}});
  assert.equal(all.day.score,123);
  merge(all,{day:{seed:4,score:56}});
  assert.equal(all.day.score,56);
});

test('Campaign stars reward each objective independently',()=>{
  const game=new Trail();game.result='won';
  game.state.steps=game.garden.par+1;assert.equal(game.medals,1);
  game.state.steps--;assert.equal(game.medals,2);
  game.state.stars=[];assert.equal(game.medals,3);
  game.state.steps++;assert.equal(game.medals,2);
  game.result='lost';assert.equal(game.medals,0);
});

test('Campaign layouts have clear starting cells and non-overlapping objectives',()=>{
  assert.equal(routes.length,GARDENS.length);
  for(const g of GARDENS){
    const game=new Trail(config('tour',g.index));
    const items=[...g.stars,g.exit,...g.rocks,...g.tunnels,...g.gate,...Object.keys(g.arrows).map(Number)];
    if(g.key>=0)items.push(g.key);
    assert.ok(items.every(p=>p>=0&&p<AREA));
    assert.equal(new Set(items).size,items.length,g.name);
    assert.ok(!game.state.snake.some(p=>items.includes(p)));
    assert.equal(game.state.fruit[0],at(8,8));
    assert.deepEqual(game.state,new Trail(config('tour',g.index,3,99)).state);
  }
});

test('Two corners buffer relative to each other, cannot reverse and survive recovery',()=>{
  let game=new Trail();
  for(const d of [-1,0,2,4,null,NaN])assert.equal(game.turn(d),false);
  assert.equal(game.turn(3),true);
  assert.equal(game.turn(1),false);
  assert.equal(game.turn(2),true);
  assert.equal(game.turn(1),false);
  const data=decode(encode(game,album(),.875));game=data.game;
  assert.equal(data.fraction,.875);
  assert.deepEqual(game.queue,[3,2]);
  game.next();assert.equal(game.head,at(5,7));
  game.next();assert.equal(game.head,at(4,7));
  assert.deepEqual(game.queue,[]);
});

test('A forced turn leaves the next legal corner queued',()=>{
  const game=new Trail(config('tour',9));
  const start=new Trail(config('tour',9));
  for(const d of '3322')play(game,d);
  assert.equal(game.head,at(3,6));
  game.turn(3);game.turn(0);
  game.next();assert.equal(game.head,at(3,5));assert.equal(game.forced,3);
  assert.deepEqual(game.queue,[0]);
  const copy=restored(game);
  copy.next();assert.equal(copy.head,at(3,4));
  copy.next();assert.equal(copy.head,at(4,4));
  for(const d of '3322330')play(start,d);
  assert.deepEqual(copy.state,start.state);
});

test('Tail tip vacates on a normal move, never through a body link',()=>{
  const game=new Trail();
  play(game,3);play(game,2);
  assert.equal(game.peek(1).cause,'');
  assert.equal(game.peek(0).cause,'Your tail');
  const tail=game.state.snake.at(-1);
  play(game,1);assert.equal(game.head,tail);
  assert.equal(game.result,'');
});

test('Stones and locked doors stop movement. Tunnels check both ends',()=>{
  const stone=new Trail(config('tour',1));
  assert.equal(stone.peek(3,[at(5,6)]).cause,'Mossy stone');
  const door=new Trail(config('tour',3));
  assert.equal(door.peek(0,[at(8,8)]).cause,'Locked gate');
  door.state.key=true;assert.equal(door.peek(0,[at(8,8)]).cause,'');
  const pass=new Trail(config('tour',6)),[a,b]=pass.garden.tunnels;
  assert.equal(tunnel(pass.garden,a),b);
  assert.equal(tunnel(pass.garden,b),a);
  assert.equal(pass.peek(0,[a-1,b,42]).cause,'Your tail');
  assert.equal(pass.peek(0,[a-1,a,42]).cause,'Your tail');
  assert.equal(pass.peek(0,[a-1,42,b]).cause,'');
});

test('Collision recovery rewinds the last eight inputs, rewinds at most twice',()=>{
  let game=new Trail();
  assert.equal(game.undo(),false);
  for(let n=0;n<11;n++)game.next();
  game=restored(game);
  assert.equal(game.result,'lost');assert.equal(game.impact.cause,'Garden wall');
  assert.ok(game.undo());assert.equal(game.state.steps,3);
  assert.equal(game.state.eaten,1);assert.equal(game.result,'');
  game=restored(game);
  assert.ok(game.undo());assert.equal(game.state.steps,0);
  assert.deepEqual(game.state,new Trail().state);
  game.next();assert.equal(game.undo(),false);assert.equal(game.credit,0);
});
test('Rewind restores RNG, body and pickups exactly on a replay',()=>{
  let game=new Trail(config('tour',2));
  const path=routes[2].slice(0,43);
  for(const d of path)play(game,d);
  const target=game.snapshot();game=restored(game);
  assert.ok(game.undo());
  for(const d of path.slice(-8))play(game,d);
  assert.deepEqual(game.state,target);
  assert.equal(game.spool.length,12);
});

test('Fruit scoring chains, doubles and resets after the eighteenth move',()=>{
  const game=new Trail();
  game.next();game.next();assert.equal(game.next().points,100);
  game.state.fruit[0]=at(9,8);assert.equal(game.next().points,200);
  assert.ok(game.state.clock>=0);
  game.state.clock=at(10,8);
  assert.ok(game.next().slow);assert.equal(game.state.slow,24);
  assert.ok(game.stepMs>TICKS[1]);
  game.state.fruit[0]=at(11,8);assert.equal(game.next().points,600);
  assert.equal(game.state.slow,23);
  game.state.steps+=18;game.next();assert.equal(game.state.combo,0);
});
test('Borders either stop the run or wrap on each axis',()=>{
  for(const [src,d,dest] of [[0,2,15],[0,3,240],[15,0,0],[255,1,15]]){
    assert.equal(crossing(src,d,false),-1);
    assert.equal(crossing(src,d,true),dest);
  }
  for(const mode of ['classic','wrap']){
    const game=new Trail(config(mode,0,1,525));
    for(let i=0;i<11;i++)game.next();
    assert.equal(game.result,mode==='classic'?'lost':'');
    assert.equal(game.canUndo,false);
    const copy=restored(game);
    if(mode==='wrap')assert.equal(copy.head,at(0,8));
    const a=album();record(a,copy);
    if(mode==='classic')assert.equal(a.high.classic1,copy.state.score);
  }
});
test('Classic mode resolves the last free cell without retrying a random spawn',()=>{
  const game=new Trail(config('classic'));
  const snake=[];
  for(let y=0;y<WIDTH;y++)for(let i=0;i<WIDTH;i++)snake.push(at(y%2?i:WIDTH-i-1,y));
  const last=snake.shift();
  game.state={...game.state,snake,dir:0,eaten:AREA-5,steps:3000,last:2999,fruit:[last],longest:1,combo:1};
  const copy=restored(game);
  assert.ok(copy.next().grows);
  assert.equal(copy.result,'won');
  assert.equal(copy.state.snake.length,AREA);
  assert.deepEqual(copy.state.fruit,[]);
  restored(copy);
});
test('Daily harvest is reproducible and finishes at 150 steps',()=>{
  const a=album();assert.match(String(today()),/^\d{8}$/);
  for(let day=1;day<=31;day++){
    let game=new Trail(config('daily',0,0,20261000+day));
    assert.deepEqual(game.state,new Trail(config('daily',0,1,20261000+day)).state);
    assert.equal(game.config.pace,2);assert.equal(game.canUndo,false);
    assert.equal(game.state.fruit.length,3);
    // Choose a clear rectangle or loop of four cells near the start.
    const paths=['00332211','00112233','333000111222','111000333222','333222111000','11223300','00032221','0000122223'];
    const path=paths.find(ds=>{
      const t=new Trail(game.config);
      for(let i=0;i<DAILY;i++)play(t,ds[i%ds.length]);
      return t.result==='won';
    });
    assert.ok(path,'No safe loop on day '+day);
    for(let i=0;i<DAILY;i++){
      play(game,path[i%path.length]);
      if(i%20===0)game=restored(game);
    }
    game=restored(game);assert.equal(game.result,'won');
    assert.equal(game.primary,'0 steps left');
    record(a,game);assert.equal(a.day.seed,game.config.seed);
  }
  assert.ok(a.day);
});
test('Malformed checkpoint data cannot create an overlapping or disconnected snake',()=>{
  const g=new Trail();g.next();
  for(const tamper of [
    o=>o.position.base.snake.fill(0),o=>o.position.base.snake[1]=122,
    o=>o.position.base.fruit[1]=o.position.base.snake[0],
    o=>o.position.base.fruit[1]=o.position.base.fruit[0],
    o=>o.position.credit=3,o=>o.position.steps=[2],o=>o.position.steps=Array(13).fill(0),
    o=>o.position.queue=[0],o=>o.position.queue=[1,3],o=>o.position.queue=[1,0,3],
    o=>o.position.fraction=1,o=>o.position.config.index=-1,o=>o.position.config.seed++,
    o=>o.position.config.mode='other',o=>o.position.base.clock=800,o=>o.position.result='won',
    o=>o.position.base.key=false,o=>o.position.failed=0,o=>o.position.base.score=-25
  ]){
    const o=JSON.parse(encode(g,album(),.5));tamper(o);
    assert.throws(()=>decode(JSON.stringify(o)),/Invalid/);
  }
  for(const t of [null,'',''.padStart(61000),'{}','null','{"format":"snake-garden/1"}'])assert.throws(()=>decode(t),/Invalid/);
});
test('Pacing accounts for mid-frame changes in speed, lag and manual pause',()=>{
  const p=new Pacer(.25),game={stepMs:100};let n=0;
  const move=()=>{n++;game.stepMs=200};
  assert.equal(p.tick(10,game,move),false);
  p.start(100);
  p.tick(225,game,move);assert.equal(n,1);assert.equal(p.fraction,.25);
  p.tick(375,game,move);assert.equal(n,2);assert.equal(p.fraction,0);
  assert.equal(p.tick(900,game,move),false);assert.equal(n,2);
  p.start(920);p.tick(950,game,move);p.stop();
  assert.equal(p.fraction,.15);assert.equal(p.tick(990,game,move),false);
});
test('Pacing yields the same phase and tick count across screen refresh rates',()=>{
  for(const hz of [30,60,90,120,144,240]){
    const p=new Pacer(),game={stepMs:163};let n=0;p.start(0);
    for(let f=1;f<=hz*10;f++)p.tick(f*1000/hz,game,()=>n++);
    assert.equal(n,61);assert.ok(Math.abs(p.fraction-(10000/163-61))<1e-8);
  }
});
test('Touch threshold rejects jitter on phones and scales within bounds',()=>{
  assert.equal(gesture(8,8,120),null);
  assert.equal(gesture(13,8,360),null);
  assert.equal(gesture(20,-7,360),0);
  assert.equal(gesture(20,21,360),1);
  assert.equal(gesture(-31,30,1500),2);
  assert.equal(gesture(3,-31,2700),3);
});
