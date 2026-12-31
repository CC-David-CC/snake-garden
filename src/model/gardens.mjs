export const WIDTH=16;
export const AREA=WIDTH**2;
export const at=(x,y)=>y*WIDTH+x;
export const col=n=>n%WIDTH;
export const row=n=>Math.floor(n/WIDTH);
export const DIRS=[[1,0],[0,1],[-1,0],[0,-1]];
export const ARROWS=['→','↓','←','↑'];
export const KEYS=['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'];
export const SPEEDS=['Step','Stroll','Classic','Dash'];
export const TICKS=[0,236,163,113];
export const CHAPTERS=[
  ['Bramble Patch','patch','Strawberries','Winding Lane'],
  ['Cherry Tree','orchard','Cherries','Picnic Swing'],
  ['Peach Court','grove','Peaches','Picnic Swing'],
  ['Vine Row','vine','Grapes','Winding Lane'],
  ['Lantern Pond','pool','Pears','Firefly Chase'],
  ['Royal Orchard','moon','Apples','Firefly Chase']
];
export const COATS=[
  ['Fig',0,'#bdeb4e','#63a334','#284527','#59861b','#fff49d'],
  ['Honey',4,'#ffcb44','#eb7834','#732721','#b63f21','#ffeb9c'],
  ['Lagoon',9,'#93fee5','#129caa','#154169','#166c86','#cfffe6'],
  ['Mulberry',16,'#eba6ff','#a454cb','#401c71','#642ca3','#ffdab3'],
  ['Pip',25,'#ff927f','#e0415c','#68152e','#fff8cc','#ffe2a2'],
  ['Bluebell',36,'#95d2ff','#427ee0','#21214b','#d8faff','#e7fdff'],
  ['Starfruit',45,'#ffec79','#e5951b','#76460f','#fffdd6','#fffacc'],
  ['Midnight',54,'#966ca7','#3a326e','#151330','#fbdd68','#edc8ff']
];
export const IDLE='Pick a direction to start.';
const line=(x,y,n,s)=>Array.from({length:n},(_,i)=>at(x,y)+i*s);
const h=(x,y,n)=>line(x,y,n,1),v=(x,y,n)=>line(x,y,n,WIDTH);
const cell=(x,y)=>at(x,y);
const plus=(x,y)=>[cell(x,y),cell(x+1,y),cell(x-1,y),cell(x,y+1),cell(x,y-1)];
// Each garden is routed by hand. The opening corridor, stars and exit are
// fixed. Subsequent harvests use the stage's seed and current body shape.
const stages=[
  ['First bite',4,72,'Eat the fruit. Gather the two gold stars, then enter the arch.',[4,4,12,11,13,3],[]],
  ['Stone path',5,90,'Use the space around the ends of the low walls.',[3,12,10,3,13,13],[h(5,5,3),h(8,10,3)]],
  ['Daisy maze',6,125,'Chain fruit within 18 steps for a score bonus.',[13,3,5,12,2,2],[h(2,5,4),v(10,2,4),v(5,9,3),h(9,11,5)]],
  ['A little key',6,125,'Take the key to open the red gates and the arch.',[3,3,12,12,13,2],[v(9,0,6),v(9,9,7)],{key:[4,12],gate:v(9,6,3)}],
  ['Twin hedges',7,100,'The blue hourglass slows the garden and doubles points.',[3,3,12,9,2,13],[v(6,1,5),v(6,10,5),v(11,3,4),v(11,9,4)],{key:[13,2],gate:v(6,6,2)}],
  ['The orchard wall',8,145,'Visit the lower grove to find the key.',[8,3,3,12,13,4],[h(0,6,6),h(9,6,7),h(7,10,6),v(3,10,2)],{key:[12,13],gate:h(6,6,3)}],
  ['Hollow log',7,125,'Step into a violet tunnel to pop out at its twin.',[7,4,8,12,14,8],[v(10,0,16)],{tunnels:[6,2,13,12]}],
  ['Secret terrace',8,110,'Tunnels keep your direction. Leave room to turn.',[2,3,12,13,1,12],[h(4,3,6),h(6,12,5),v(3,5,2),v(12,8,3)],{tunnels:[2,10,12,4]}],
  ['The sun dial',9,145,'Find the key in the far courtyard.',[2,2,8,13,14,10],[v(10,0,5),v(10,8,8),h(3,4,4),h(4,11,3)],{key:[14,2],gate:v(10,5,3),tunnels:[2,12,13,6]}],
  ['Falling leaves',8,130,'An arrow turns you for the next step. Avoid riding it back into your tail.',[5,2,11,13,13,3],[h(4,5,5),h(8,10,5)],{arrows:[[3,5,3],[9,5,0],[7,10,2],[13,10,1]]}],
  ['Grape rush',9,104,'Follow the arrows around the four islands.',[8,2,7,13,14,7],[plus(4,4),plus(11,4),plus(4,11),plus(11,11)],{arrows:[[7,4,1],[8,11,3],[13,7,2],[2,9,0]]}],
  ['Wishing well',10,135,'An open gate makes a handy shortcut through the middle.',[5,5,12,10,7,2],[h(4,3,8),v(4,4,3),v(11,4,3),h(4,12,8),v(4,9,3),v(11,9,3)],{key:[7,11],gate:h(7,7,3),arrows:[[2,3,1],[13,12,3]],tunnels:[6,6,13,6]}],
  ['Across the water',9,107,'Turquoise edges wrap to the opposite side. Cross anywhere.',[2,2,13,13,12,2],[h(4,4,7),h(6,11,7),v(11,6,3)],{wrap:true}],
  ['Reed islands',10,110,'Try crossing the water to reach the farther fruit.',[14,4,2,11,8,13],[plus(3,4),plus(8,4),plus(12,10),h(5,11,3)],{wrap:true,tunnels:[2,9,12,5]}],
  ['Silver current',11,120,'Use a current to carry you along the banks.',[6,5,11,11,3,12],[v(5,1,5),v(10,10,5),h(8,5,5),h(3,10,5)],{wrap:true,key:[13,13],gate:v(10,6,3),arrows:[[7,2,0],[8,13,2],[3,6,3],[12,9,1]]}],
  ['Garden of glass',10,130,'Pick your route through the hedges. Save space for your tail.',[7,2,7,13,13,5],[v(3,2,4),v(3,10,4),v(12,3,4),v(12,10,4),h(6,5,4),h(6,10,4)],{key:[2,9],gate:v(11,6,3),tunnels:[8,7,2,3]}],
  ['Lantern waltz',11,125,'Arrows guide you around the central court.',[2,7,13,7,8,4],[v(4,3,3),v(11,3,3),v(4,10,3),v(11,10,3),h(6,2,4),h(6,13,4),h(6,6,3),h(7,10,3)],{arrows:[[6,4,0],[9,4,1],[9,12,2],[6,12,3]],tunnels:[3,13,13,2]}],
  ['The midnight feast',12,125,'One last key and two last stars. Bring the harvest home!',[2,13,13,2,8,3],[h(5,5,6),h(5,11,6),v(4,2,4),v(11,11,3),v(2,10,2),v(13,5,3)],{wrap:true,key:[13,13],gate:h(7,6,3),tunnels:[2,3,11,7],arrows:[[7,2,1],[3,10,1],[12,8,3],[7,13,0]]}]
];
const coords=(points)=>[at(points[0],points[1]),at(points[2],points[3])];
export const GARDENS=stages.map(([name,goal,par,hint,points,rocks,special={}],index)=>({
  name,index,chapter:Math.floor(index/3),goal,par,hint,stars:coords(points),exit:at(points[4],points[5]),
  rocks:rocks.flat(),key:special.key?at(...special.key):-1,gate:special.gate||[],
  tunnels:special.tunnels?coords(special.tunnels):[],arrows:Object.fromEntries((special.arrows||[]).map(([x,y,d])=>[at(x,y),d])),
  wrap:special.wrap===true
}));
export const blank=(wrap=false)=>({
  name:wrap?'Open borders':'Classic',index:0,chapter:0,goal:AREA-4,par:0,hint:wrap?'Cross an edge to wrap around.':'Stay inside the garden.',
  stars:[],rocks:[],key:-1,exit:-1,gate:[],tunnels:[],arrows:{},wrap
});
export function crossing(cell,direction,wrap){
  const [dx,dy]=DIRS[direction];
  const x=col(cell)+dx,y=row(cell)+dy;
  if(!wrap&&(x<0||x>=WIDTH||y<0||y>=WIDTH))return -1;
  return at((x+WIDTH)%WIDTH,(y+WIDTH)%WIDTH);
}
export const opposite=(a,b)=>Math.abs(a-b)===2;
export function tunnel(garden,entry){
  const index=garden.tunnels.indexOf(entry);
  return index<0?entry:garden.tunnels[1-index];
}
