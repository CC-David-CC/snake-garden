import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindGameWorkspace} from '../src/view/checkpoint.ts';

function fixture(guest){
  const owner=guest?'anonymous-1':'alice',ctrl=new AbortController(),path='/Garden.game.json';
  const session={public:{kind:guest?'anonymous':'registered',sub:owner}};
  const files={temporary:guest,read:async()=>current};
  const current={version:'v1',status:'ok',data:new TextEncoder().encode('{"hello":1}')};
  const context={owner,storage:guest?'temporary':'mirror',valid:()=>true,files};
  const host={w:{},session:()=>session,storage:{
    signedInSubject:()=>guest?null:owner,workspaceOwner:()=>owner,
    mirrorFileContext:async()=>{assert.equal(guest,false);return context},
    workspaceMirrorContext:async()=>{assert.equal(guest,true);return context}
  }};
  const bind=()=>bindGameWorkspace(host,ctrl.signal);
  return {host,ctrl,current,context,path,bind};
}

for(const guest of [true,false]){
  const name=guest?'guest':'member';
  test(name+' restores only the selected file in its original workspace',async()=>{
    const f=fixture(guest);
    const launch=await f.bind().checkpoint(f.path,f.current.data);
    f.host.w.launchContext=launch;
    const binding=f.bind();
    assert.equal((await binding.fileContext()),f.context);
    const snapshot=await binding.readCheckpoint(f.context,f.path,binding.launch);
    await snapshot.verify();
    assert.deepEqual(snapshot.binding,launch);
    assert.deepEqual(snapshot.data,f.current.data);
    f.current.version='v2';
    await assert.rejects(snapshot.verify(),/changed/);
    f.current.data=new Uint8Array(2);
    await assert.rejects(binding.readCheckpoint(f.context,f.path,binding.launch),/changed/);
  });
  test(name+' cannot cross an account switch during asynchronous work',async()=>{
    for(const change of [f=>f.ctrl.abort(),f=>f.host.session=()=>({}),f=>f.context.owner='elsewhere',
      f=>f.context.files.temporary=!guest,f=>f.host.w.ownerSub='elsewhere']){
      const f=fixture(guest),binding=f.bind();
      const result=binding.fileContext();change(f);
      await assert.rejects(result,/changed/);
    }
  });
  test(name+' rejects stale selections without replacing a running game',async()=>{
    const f=fixture(guest);
    f.host.w.launchContext=await f.bind().checkpoint(f.path,f.current.data);
    const binding=f.bind();
    const snapshot=await binding.readCheckpoint(f.context,f.path,binding.launch);
    f.host.w.launchContext={...binding.launch};
    await assert.rejects(snapshot.verify(),/changed/);
    f.host.w.launchContext.path='/../unrelated';
    assert.equal(f.bind().valid(),false);
  });
}
