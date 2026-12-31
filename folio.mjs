import {el,button} from './cabinet.mjs';
import {bindGameWorkspace} from './src/view/checkpoint.ts';

// The host chooses the storage provider for this specific window. All reads
// are checked again after decoding, before swapping out the playable session.
export function folio({host,signal,dialog,game,title,serialize,prepare,afterLoad,canSave,pause}){
  const account=bindGameWorkspace(host,signal),w=host.w;
  if(!account.valid())throw Error('Reopen this game in the current workspace.');
  if(w){w.ownerSub=account.owner;w[game]={dirty:false}}
  const path=host.ui.appInput(title+' save path',account.launch?.path||'/'+title+'.game.json');
  const warning=el('p','cd-note'),status=el('p','cd-note');
  status.setAttribute('role','status');warning.hidden=true;
  let bound=null,dirty=false,busy=false,revision=0,unwatch,watchId=0;
  const current=context=>account.valid()&&context.valid()&&context.owner===account.owner&&
    (account.temporary?context.storage==='temporary'&&context.files.temporary===true:
      context.storage!=='temporary'&&!context.files.temporary);
  const confirm=(text,options)=>host.ui.confirm?host.ui.confirm(text,{...options,danger:true,signal}):Promise.resolve(false);
  const change=v=>{dirty=v;if(w)w[game]={dirty:v}};
  const check=(context,rev=revision)=>{
    if(!current(context))throw Error('The workspace changed. Reopen this game.');
    if(revision!==rev)throw Error('Your game changed. Try again.');
  };
  const tell=text=>{if(account.valid())status.textContent=text};
  function clear(){
    watchId++;unwatch?.();unwatch=null;warning.hidden=true;status.textContent='';
  }
  function detach(){
    clear();bound=null;change(false);revision++;
    path.value='/'+title+'.game.json';
    if(w){delete w.launchContext;w.title=title}
  }
  function bind(context,target,version,binding){
    clear();
    bound={target,version};path.value=target;
    if(w){w.launchContext=binding;w.title=target.split('/').pop()+' — '+title}
    async function watch(){
      const n=++watchId;
      if(!current(context)||target!==bound?.target)return;
      let message='';
      try{
        const versionNow=context.files.stat?await context.files.stat(target):await context.files.read(target);
        if(versionNow.status==='conflict'||versionNow.version!==version)message='This file has changed. Reopen it or save a copy.';
      }catch{message='The saved file is unavailable. Use another file name.'}
      if(n===watchId&&current(context)){warning.textContent=message;warning.hidden=!message}
    }
    unwatch=context.files.subscribe?.(watch);queueMicrotask(watch);
  }
  async function choose(){
    if(busy||!account.valid())return;
    busy=true;
    try{
      const dir=await host.storage.pickFolder({signal});
      if(!dir||!account.valid())return;
      const context=await account.fileContext();check(context);
      path.value=context.path((dir==='/'?'':dir)+'/'+context.name(path.value.split('/').pop()||title+'.game.json'));
    }catch(e){tell(e.message)}finally{busy=false}
  }
  async function save(){
    if(!account.valid()||busy||!canSave())return;
    pause();busy=true;
    const wasDirty=dirty,rev=revision;
    let committed=false;
    change(true);
    try{
      const requested=path.value;
      const text=serialize(),data=new TextEncoder().encode(text);
      if(data.byteLength>1024**2)throw Error('Save too large for this game.');
      const context=await account.fileContext();
      check(context,rev);
      const target=context.path(requested);
      if(!target.toLowerCase().endsWith('.game.json'))throw Error('Use a .game.json file name.');
      let expected=null;
      try{
        const old=context.files.stat?await context.files.stat(target):await context.files.read(target);
        check(context,rev);
        if(old.status==='conflict')throw Error('Resolve this conflict in Files first.');
        if(bound?.target===target){
          if(old.version!==bound.version)throw Error('The file has changed. Save a copy or reopen it.');
        }else if(!await confirm('Replace '+target+'?',{title:'Replace saved game',confirmLabel:'Replace',cancelLabel:'Cancel'})){
          tell('Save canceled.');return;
        }
        expected=old.version;
      }catch(e){
        if(e.message!=='File not found.')throw e;
        if(bound?.target===target)throw Error('The saved file was removed. Use a new name.');
      }
      check(context,rev);
      const binding=await account.checkpoint(target,data);
      check(context,rev);
      const result=await context.files.write(target,data,expected);
      check(context);
      bind(context,target,result.version,binding);
      const conflict=result.status==='conflict';
      committed=true;change(conflict||rev!==revision);
      tell(conflict?'Resolve the conflicted save in Files.':account.temporary?'Saved in this tab.':'Saved to My files.');
    }catch(e){tell('Could not save. '+e.message)}
    finally{if(!committed&&account.valid()&&rev===revision)change(wasDirty);busy=false}
  }
  async function open(selected){
    if(!account.valid()||busy)return;
    busy=true;pause();
    let candidate;
    try{
      const rev=revision;
      if(dirty&&!await confirm('Open another game and discard unsaved progress?',{title:'Open saved game',confirmLabel:'Discard progress',cancelLabel:'Keep playing'}))return;
      if(!account.valid())return;
      const choice=selected?.path||await host.storage.pickFile({extensions:['.game.json'],signal});
      if(!choice||!account.valid())return;
      const context=await account.fileContext();
      const target=context.path(choice),file=await account.readCheckpoint(context,target,selected);
      check(context,rev);
      if(file.data.byteLength>1024**2)throw Error('This checkpoint is too large.');
      candidate=await prepare(new TextDecoder('utf-8',{fatal:true}).decode(file.data));
      await file.verify();check(context,rev);
      dialog.hide();candidate.commit();candidate=null;
      bind(context,target,file.version,file.binding);
      revision++;change(false);afterLoad();
    }catch(e){
      if(selected&&account.valid())show();
      tell('Could not open. '+e.message);
    }finally{candidate?.dispose?.();busy=false}
  }
  function show(back=dialog.hide){
    const body=el('div','cd-stack'),actions=el('div','cd-row');
    const label=el('label','cd-stack','Save path');label.append(path);
    path.style.width='100%';
    const canWrite=canSave();
    if(canWrite)body.append(label,button('Choose folder',choose));
    actions.append(button(account.openLabel,()=>open()));
    if(canWrite)actions.append(button(account.saveLabel,save,'cd-primary'));
    body.append(actions,warning,status,el('p','cd-note',account.temporary?account.guestHint:'Named files and quick resume are separate.'));
    if(!host.storage.pickFile)body.replaceChildren(el('p','','Play on the desktop to use Files. Quick resume is available here.'));
    dialog.show('Game files',body,()=>{if(!busy)back()});
  }
  return {show,detach,mark(){revision++;change(true)},get busy(){return busy},get dirty(){return dirty},get launch(){return account.launch},
    load:()=>open(account.launch),dispose(){clear()},current:()=>account.valid()};
}
