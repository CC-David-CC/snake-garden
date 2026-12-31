// Advance on fixed logical steps. Preserve the fraction, even across a
// clock pickup, and pause after an interruption instead of skipping turns.
export class Pacer {
  constructor(fraction=0){
    this.fraction=fraction;
    this.last=null;
  }
  start(now){this.last=now}
  stop(){this.last=null}
  tick(now,game,move){
    if(!Number.isFinite(now)||this.last===null)return false;
    if(now<=this.last)return true;
    let elapsed=now-this.last;
    this.last=now;
    if(elapsed>470){this.stop();return false}
    while(game.stepMs&&elapsed>0&&!game.result){
      const remaining=game.stepMs*(1-this.fraction);
      if(elapsed+1e-8<remaining){this.fraction+=elapsed/game.stepMs;break}
      elapsed-=remaining;
      this.fraction=0;
      move();
      if(this.last===null)break;
    }
    return true;
  }
}
export function gesture(dx,dy,size){
  const threshold=Math.max(10,Math.min(size*.047,31));
  if(Math.max(Math.abs(dx),Math.abs(dy))<threshold)return null;
  if(Math.abs(dx)>=Math.abs(dy))return dx>0?0:2;
  return dy>0?1:3;
}
