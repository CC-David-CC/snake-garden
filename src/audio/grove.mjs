import {col} from '../model/gardens.mjs';

export function orchardAudio(audio){
  const v=audio.voice.bind(audio);
  function step(event){
    const p=(col(event.cell)-7.5)/12;
    if(event.cause){
      v(170,47,.30,.135,'triangle');
      v(810,140,.164,.19,'noise');
    }else if(event.star){
      v(961,1124,.10,.098,'sine',0,p);
      v(1924,1770,.5,.046,'sine',.044,p);
      v(3388,4621,.3,.094,'noise',0,p);
    }else if(event.key){
      v(452,571,.12,.108,'triangle',0,p);
      v(1100,250,.127,.22,'noise',.11,p);v(2220,2159,.361,.039,'sine',.16,p);
    }else if(event.slow){
      v(390,110,.39,.105,'sine',0,p);v(2800,160,.34,.125,'noise',0,p);
    }else if(event.grows){
      v(320,160,.09,.18,'sine',0,p);
      v(1700,350,.077,.173,'noise',.01,p);
      v(640,1170,.135,.079,'triangle',.039,p);
    }else if(event.cell!==event.entry){
      v(220,1240,.164,.11,'sine',0,-p);v(2080,510,.123,.074,'sine',.098,p);
    }
  }
  function back(){
    v(150,2100,.29,.16,'noise');v(160,701,.24,.081,'triangle');
  }
  function turn(){
    v(980,405,.047,.064,'noise');
  }
  function win(){
    // Rising rush of leaves and seeds landing in the basket.
    v(790,3650,.384,.18,'noise');
    for(let i=0;i<15;i++)v(3150,540,.1,.097,'noise',.109+.68*Math.random(),Math.random()*1.5-.75);
    v(1150,670,.8,.051);
  }
  return {step,back,win,turn};
}
