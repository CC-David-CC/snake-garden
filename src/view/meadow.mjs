import {el,imageURL} from '../../cabinet.mjs';
import {WIDTH,AREA,COATS,DIRS,col,row,crossing} from '../model/gardens.mjs';
import {distance} from '../model/trail.mjs';

const tau=2*Math.PI;
const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x));
const xy=p=>[col(p)+.5,row(p)+.5];
const grass=[
  ['#69923c','#79a445','#375225','#b6d567'],
  ['#599046','#649948','#285633','#a7cc5d'],
  ['#aa8740','#ba944a','#65462d','#f8d66e'],
  ['#a05840','#ad6746','#693647','#efae65'],
  ['#31796d','#428675','#124656','#87c399'],
  ['#345577','#3d6482','#192846','#79afb1']
];
function circle(g,x,y,r,fill){
  g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=fill;g.fill();
}
function oval(g,x,y,w,h,rot,fill){
  g.beginPath();g.ellipse(x,y,w,h,rot,0,tau);g.fillStyle=fill;g.fill();
}
function rect(g,x,y,w,h,r,c){
  g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=c;g.fill();
}
function path(g,points,width,stroke){
  g.beginPath();g.moveTo(...points[0]);
  for(const point of points.slice(1))g.lineTo(...point);
  g.lineJoin=g.lineCap='round';g.lineWidth=width;g.strokeStyle=stroke;g.stroke();
}
function daisy(g,x,y,scale){
  g.save();g.translate(x,y);g.scale(scale,scale);
  for(let i=0;i<7;i++){
    g.rotate(tau/7);
    oval(g,0,-.53,.28,.5,0,'#38201d87');
    oval(g,.01,-.58,.24,.45,0,'#fffcdf');
  }
  circle(g,0,0,.43,'#d97709');circle(g,-.06,-.06,.31,'#ffce32');
  circle(g,-.12,-.12,.12,'#ffef95');g.restore();
}
function arrow(g,x,y,d,ink,r){
  g.save();g.translate(x,y);g.rotate(d*Math.PI*.5);g.scale(r,r);
  path(g,[[-.82,0],[.8,0]],.37,ink);
  path(g,[[.09,-.75],[.84,0],[.09,.75]],.37,ink);
  g.restore();
}
function chevron(g,x,y,d,color,r){
  g.save();g.translate(x,y);g.rotate(d*Math.PI*.5);
  path(g,[[-r*.5,-r],[r*.4,0],[-r*.5,r]],r*.53,color);g.restore();
}
function portal(g,x,y,t){
  circle(g,x,y,.49,'#331550');circle(g,x,y,.42,'#b771ff');
  circle(g,x,y,.305,'#270f53');
  g.save();g.translate(x,y);g.rotate(t*.003);
  g.strokeStyle='#ffcef9';g.lineWidth=.059;g.lineCap='round';
  for(let i=0;i<3;i++){
    g.rotate(tau/3);g.beginPath();g.moveTo(.1,0);g.bezierCurveTo(.3,-.1,.5,.085,.3,.27);g.stroke();
  }
  g.restore();
}
function lock(g,x,y){
  rect(g,x-.48,y-.455,.96,.91,.12,'#6e2618');
  rect(g,x-.42,y-.405,.84,.80,.09,'#c24923');
  for(const dx of [-.3,0,.3])rect(g,x+dx-.045,y-.4,.09,.76,.035,'#fe8d3c');
  rect(g,x-.42,y-.09,.84,.2,.04,'#602112');
  circle(g,x,y,.265,'#57220f');circle(g,x,y,.216,'#ffd168');circle(g,x,y-.03,.093,'#521c25');
  rect(g,x-.04,y,.08,.125,.035,'#521c25');
}
function arch(g,x,y,open,t){
  const c=open?'#fff66e':'#dfbe88';
  g.save();g.translate(x,y);
  if(open){
    const light=g.createRadialGradient(0,0,.32,0,0,.86);
    light.addColorStop(0,'#ffef63c7');light.addColorStop(1,'#fff69a00');
    circle(g,0,0,.89,light);
  }
  rect(g,-.42,-.43,.84,.91,[.42,.42,.06,.06],'#412522');
  rect(g,-.36,-.37,.72,.82,[.36,.36,.03,.03],c);
  rect(g,-.265,-.276,.53,.76,[.26,.26,0,0],open?'#126144':'#54391e');
  rect(g,-.47,.365,.94,.1,.045,'#fadd92');
  if(!open){
    for(const n of [-.14,0,.14])rect(g,n-.03,-.08,.06,.43,.03,'#997545');
    rect(g,-.285,.06,.57,.075,.02,c);
  }else arrow(g,0,.059+.044*Math.sin(t*.007),3,'#fff9a5',.215);
  for(const d of [-1,1]){
    circle(g,d*.27,-.285,.162,open?'#84c341':'#365636');circle(g,d*.12,-.425,.12,'#578736');
    if(open)daisy(g,d*.24,-.345,.108);
  }
  g.restore();
}
function soil(g,level,contrast){
  const [dark,light,shadow,sun]=contrast?['#103528','#1c493a','#96b593','#96b593']:grass[level.chapter];
  let rng=94+level.index*7;
  const next=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296};
  for(let i=0;i<AREA;i++){
    const x=col(i),y=row(i);
    g.fillStyle=(x+y)%2?light:dark;g.fillRect(x,y,1.015,1.015);
    g.fillStyle=contrast?'#ffffff32':shadow+'34';
    g.fillRect(x,y,1,.025);g.fillRect(x,y,.025,1);
    if(contrast)continue;
    for(let j=0;j<10;j++){
      let a=x+next(),b=y+next(),ink=next()<.5?sun+'3d':shadow+'35';
      oval(g,a,b,.013,.025+next()*.04,(next()-.5)*2,ink);
    }
    if(next()>.74){
      let a=x+.18+next()*.64,b=y+.18+next()*.64;
      for(const k of [-1,0,1])oval(g,a+k*.06,b-.028,.026,.067+next()*.062,k*.46,k===1?sun+'7f':shadow+'57');
    }
  }
  if(!contrast){
    const vignette=g.createRadialGradient(8,6,2,8,8,11.1);
    vignette.addColorStop(0,'#fffba111');vignette.addColorStop(.73,'#22003009');vignette.addColorStop(1,'#1c190d4c');
    g.fillStyle=vignette;g.fillRect(0,0,16,16);
  }
  if(level.wrap)for(let i=0;i<16;i+=2){
    g.save();
    for(let side=0;side<4;side++){
      rect(g,i+.1,0,1.76,.06,.03,'#9affea');
      chevron(g,i+.96,.155,3,'#a2fffa',.13);
      g.translate(16,0);g.rotate(Math.PI/2);
    }
    g.restore();
  }
}
function shine(g,x,y,level){
  circle(g,x,y,.19*level,'#fff4b6aa');
  path(g,[[x,y-.13*level],[x,y+.13*level]],.042,'#fffbe5');
  path(g,[[x-.13*level,y],[x+.13*level,y]],.042,'#fffbe5');
}

function drawHead(g,x,y,d,t,color,meal,impact,blink){
  const [,,lime,leaf,outline,,belly]=color;
  g.save();g.translate(x,y);g.rotate(d*Math.PI*.5);
  const flick=Math.max(0,Math.sin(t*.004+1.7))**8;
  if(!impact&&flick>.08){
    const tip=.62+.28*flick;
    path(g,[[.31,0],[tip,0]],.061,'#921e32');
    path(g,[[.46,0],[tip,0]],.035,'#ff5766');
    path(g,[[tip+.139,-.088],[tip,0],[tip+.129,.086]],.047,'#b71735');
  }
  const size=1+.08*meal;
  g.scale(size,size);
  oval(g,.036,0,.543,.517,0,outline);
  const fill=g.createRadialGradient(-.14,-.14,.05,.04,.04,.58);
  fill.addColorStop(0,'#fff9ad');fill.addColorStop(.45,lime);fill.addColorStop(.92,leaf);fill.addColorStop(1,outline);
  oval(g,.02,0,.494,.463,0,fill);
  oval(g,.33,0,.215,.373,0,belly);
  if(meal>.1)oval(g,.41,0,.101,.2*meal,0,'#601628');
  oval(g,.305,0,.214,.305,0,lime);
  for(const side of [-1,1]){
    const a=-.014,b=.31*side;
    circle(g,a,b,.228,outline);
    circle(g,a+.006,b,.18,'#fff5c9');
    if(impact){
      path(g,[[a-.099,b-.093],[a+.082,b+.093]],.051,outline);
      path(g,[[a-.099,b+.093],[a+.082,b-.093]],.051,outline);
    }else if(blink){
      path(g,[[a,b-.12],[a-.05,b],[a,b+.12]],.053,outline);
    }else{
      circle(g,a+.049,b,.138,'#54291d');
      circle(g,a+.074,b,.109,'#18162a');
      circle(g,a+.126,b-.057,.045,'white');
      circle(g,a+.047,b+.043,.021,'#fff9dd');
    }
    oval(g,.397,side*.104,.041,.027,.18,outline);
  }
  daisy(g,-.315,-.33,.243);
  g.restore();
}
function body(g,positions,t,coat,dir,impact,meal,blink){
  const color=COATS[coat],[,,lime,leaf,outline,mark,belly]=color;
  const segments=[];
  let part=[];
  for(const [i,p] of positions.entries()){
    const prev=positions[i-1];
    if(prev&&Math.abs(prev[0]-p[0])+Math.abs(prev[1]-p[1])>1.54){
      if(part.length)segments.push(part);part=[];
    }
    part.push(p);
  }
  if(part.length)segments.push(part);
  for(const chunk of segments){
    const [x,y]=chunk.at(-1);
    for(const [w,off,fill] of [[.83,.095,'#211e136b'],[.8,.02,outline],[.689,.04,belly],[.646,-.023,leaf],[.49,-.095,lime]]){
      g.save();g.translate(0,off);if(chunk.length===1)circle(g,x,y,w/2,fill);
      else{
        g.lineCap=g.lineJoin='round';g.lineWidth=w;g.strokeStyle=fill;
        g.beginPath();g.moveTo(...chunk[0]);
        for(let i=1;i<chunk.length-1;i++){
          const [ax,ay]=chunk[i],[bx,by]=chunk[i+1];
          g.quadraticCurveTo(ax,ay,(ax+bx)*.5,(ay+by)*.5);
        }
        g.lineTo(x,y);g.stroke();
      }
      g.restore();
    }
  }
  for(let i=positions.length-1;i>0;i--){
    const [x,y]=positions[i];
    const rotation=Math.atan2(positions[i-1][1]-y,positions[i-1][0]-x);
    oval(g,x,y-.065,.232,.156,rotation,mark);
    oval(g,x-.065,y-.103,.103,.045,rotation,'#fffbd640');
    if(i%2===1)circle(g,x+.09,y-.14,.036,belly);
  }
  drawHead(g,...positions[0],dir,t,color,meal,impact,blink);
}
export function portrait(canvas,coat){
  const g=canvas.getContext('2d');
  canvas.width=canvas.height=144;
  g.setTransform(114,0,0,114,70,71);
  drawHead(g,0,0,3,850,COATS[coat],0,false,false);
}
export function meadow(container,signal,refresh){
  const field=el('div','sg-field'),fixed=el('canvas','sg-soil'),canvas=el('canvas','sg-snake');
  field.setAttribute('role','img');field.setAttribute('aria-label','Garden board');
  canvas.setAttribute('aria-hidden','true');fixed.setAttribute('aria-hidden','true');
  container.append(field);field.append(fixed,canvas);
  const terrain=fixed.getContext('2d'),g=canvas.getContext('2d');
  const sheets=[new Image(),new Image()];
  let styleKey='',lastBody=null,lastTime=0,ate=-1000,bursts=[],width=0,changed=true;
  sheets.forEach((img,i)=>{
    img.addEventListener('load',()=>{changed=true;refresh()},{signal});
    img.src=imageURL(i?'tools':'harvest');
  });
  function art(ctx,kind,index,x,y,r=1){
    const img=sheets[kind],columns=kind?2:3;
    if(!img.naturalWidth){
      circle(ctx,x,y,.43,kind?['#76665d','#ffca35','#53b2fa','#ffce54'][index]:'#ed3828');return;
    }
    const a=img.naturalWidth/columns,b=img.naturalHeight/2;
    ctx.drawImage(img,(index%columns)*a,Math.floor(index/columns)*b,a,b,x-r*.5,y-r*.5,r,r);
  }
  function measure(){
    const rect=container.getBoundingClientRect();
    const side=Math.floor(Math.min(rect.width,rect.height));
    if(!side)return false;
    field.style.setProperty('--size',side+'px');
    const size=Math.round(side*Math.min(4,window.devicePixelRatio||1));
    if(size!==width){
      width=size;
      for(const c of [fixed,canvas]){
        c.width=c.height=size;
        c.getContext('2d').setTransform(size/WIDTH,0,0,size/WIDTH,0,0);
      }
      changed=true;
    }
    return true;
  }
  const observer=new ResizeObserver(()=>{if(measure())refresh()});observer.observe(container);
  function backdrop(game,contrast){
    const gd=game.garden;
    const key=[gd.index,gd.wrap,game.config.mode,game.state.key,contrast].join();
    if(styleKey===key&&!changed)return;
    styleKey=key;changed=false;
    field.classList.toggle('sg-wrap',gd.wrap);
    soil(terrain,gd,contrast);
    for(const p of gd.rocks){
      const [x,y]=xy(p);
      oval(terrain,x,y+.25,.465,.26,0,'#1720149a');
      if(contrast)circle(terrain,x,y,.493,'#fbf2d4');
      art(terrain,1,0,x,y,1.097);
    }
    for(const [p,d] of Object.entries(gd.arrows)){
      const [x,y]=xy(+p);
      rect(terrain,x-.452,y-.45,.904,.90,.205,'#1c423f');
      rect(terrain,x-.39,y-.386,.78,.756,.16,'#037d89');
      arrow(terrain,x,y,d,'#aaffea',.342);
    }
    for(const p of gd.gate){
      const [x,y]=xy(p);
      if(game.state.key)rect(terrain,x-.45,y-.045,.9,.09,.04,'#ffe39b72');
      else lock(terrain,x,y);
    }
  }
  function reset(){
    lastBody=null;ate=-1000;bursts=[];changed=true;
  }
  function motion(previous,event,now,reduced){
    lastBody=previous;lastTime=now;
    if(event.grows)ate=now;
    if(event.cause||reduced||!(event.grows||event.star||event.key||event.slow||event.entry!==event.cell))return;
    const [x,y]=xy(event.cell);
    for(let i=0;i<17;i++){
      const angle=i*tau/17,speed=.4+Math.random()*1.17;
      bursts.push({x,y,u:Math.cos(angle)*speed,v:Math.sin(angle)*speed,birth:now,i,
        color:event.star?'#ffdb44':event.grows?'#ff8866':event.slow?'#94ecff':event.key?'#f7b54d':'#e0a1ff'});
    }
  }
  function paint(game,now,playing,coat,options){
    if(!width&&!measure())return;
    const {contrast,reduced,guide}=options;
    const gd=game.garden,s=game.state,t=reduced?0:now;
    backdrop(game,contrast);
    g.clearRect(0,0,16,16);
    for(const p of gd.tunnels)portal(g,...xy(p),t);
    if(game.tour)arch(g,...xy(gd.exit),game.open,t);
    function item(p,kind,index,glow,sz){
      const [x,y]=xy(p),pulse=reduced?0:Math.sin(t*.004+p);
      const effect=g.createRadialGradient(x,y,.24,x,y,.76+pulse*.04);
      effect.addColorStop(0,glow);effect.addColorStop(1,glow.slice(0,7)+'00');
      circle(g,x,y,.84,effect);
      oval(g,x,y+.34,.379,.123,0,'#240d1959');
      if(contrast)circle(g,x,y,.504,'#06132b');
      art(g,kind,index,x,y-.025-pulse*.033,sz+pulse*.035);
    }
    for(const p of s.fruit)item(p,0,game.classic?s.eaten%6:game.daily?(p+s.eaten)%6:gd.chapter,'#fff792be',1.14);
    if(!s.key)item(gd.key,1,3,'#fff699ba',1.025);
    for(const p of s.stars){item(p,1,1,'#ffde52a0',1.04);if(!reduced){
      const [x,y]=xy(p);shine(g,x+.28,y-.29,.57+.41*Math.sin(t*.007+p));
    }}
    if(s.clock>=0&&(s.age<42||reduced||t%340<240))item(s.clock,1,2,'#6de3ffcd',1.01);
    const duration=game.stepMs?game.stepMs*.68:106;
    const k=lastBody&&playing&&!reduced?clamp((now-lastTime)/duration):1;
    const positions=s.snake.map((pos,i)=>{
      const old=lastBody?.[i]??pos;
      if(k===1||distance(old,pos)>1)return xy(pos);
      const [a,b]=xy(old),[x,y]=xy(pos);
      return [a+(x-a)*k,b+(y-b)*k];
    });
    const [x,y]=positions[0];
    if(s.slow&&!game.result){
      const glow=g.createRadialGradient(x,y,.33,x,y,1.15);
      glow.addColorStop(0,'#abf3ff');glow.addColorStop(1,'#5ee1ff00');circle(g,x,y,1.15,glow);
    }
    const impact=game.result==='lost';
    body(g,positions,t,coat,s.dir,impact,reduced?0:clamp(1-(now-ate)/275),!reduced&&t%3555>3425);
    const direction=game.heading,[dx,dy]=DIRS[direction];
    if(!game.result&&guide){
      const trial=game.peek();
      const c=trial.cause?'#fc6264':'#f8ffa0';
      const nx=x+dx*.82,ny=y+dy*.82;
      chevron(g,nx,ny,direction,'#293320',.222);chevron(g,nx,ny,direction,c,.166);
      if(trial.cause){
        circle(g,clamp(nx,.24,15.76),clamp(ny,.24,15.76),.21,'#952024');
        const tx=clamp(nx,.24,15.76),ty=clamp(ny,.24,15.76);
        path(g,[[tx,ty-.12],[tx,ty+.025]],.05,'#fff');circle(g,tx,ty+.118,.035,'white');
      }
    }
    bursts=bursts.filter(b=>!reduced&&now-b.birth<595);
    for(const b of bursts){
      const f=(now-b.birth)/595;
      g.globalAlpha=1-f;
      const cx=b.x+b.u*f,cy=b.y+b.v*f-1.56*f+1.54*f*f;
      if(b.i%3===1)shine(g,cx,cy,.97-f*.6);
      else oval(g,cx,cy,.07,.123,f*4.5+b.i,b.color);
    }
    g.globalAlpha=1;
    if(impact){
      const [a,b]=DIRS[game.impact.dir],x=clamp(col(game.head)+.5+a,.36,15.64),y=clamp(row(game.head)+.5+b,.36,15.64);
      circle(g,x,y,.362,'#aa2926');
      for(const i of [-1,1])path(g,[[x-.15,y+.15*i],[x+.15,y-.15*i]],.09,'#fff2ba');
    }
  }
  return {field,paint,reset,measure,motion,dispose(){observer.disconnect();for(const c of [fixed,canvas])c.width=c.height=0;reset()}};
}
