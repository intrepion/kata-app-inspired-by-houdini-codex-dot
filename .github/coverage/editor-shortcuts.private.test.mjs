import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
test('editor boots, edits the title, undoes and redoes, and updates playback', async()=>{
 const ids=new Map(), pending=[], raf=[], downloads=[], blobs=[], docEvents={}; let exportFails=false, resize, allowReplace=false;
 const ctx={fillRect(){},createRadialGradient(){return {addColorStop(){}}},beginPath(){},moveTo(){},lineTo(){},stroke(){},fill(){},arc(){}};
 class El {
  constructor(tag='div'){this.tag=tag;this.events={};this.children=[];this.style={};this.dataset={};this.attrs={};}
  get innerHTML(){return this.html;} set innerHTML(s){this.html=s;this.children=[];for(const m of s.matchAll(/<(input|output|button)\b[^>]*\bid="([^"]+)"/g)){const el=new El(m[1]);ids.set(m[2],el);this.children.push(el);}}
  append(...x){this.children.push(...x);}
  replaceChildren(...x){this.children=x;}
  addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
  setAttribute(k,v){this.attrs[k]=v;}
  querySelector(tag){return this.children.find(x=>x.tag===tag);}
  event(k,details={}){for(const f of this.events[k]??[])f({target:this,...details});return this['on'+k]?.();}
  showModal(){this.open=true;} close(){this.open=false;} matches(s){return s.split(',').includes(this.tag);} focus(){this.focused=true;} setPointerCapture(id){this.captured=id;}
  classList={toggle(){}}; getBoundingClientRect(){return {width:400,height:240};}
  getContext(k){assert.equal(k,'2d');return ctx;} click(){if(this.tag==='a')downloads.push(this.download);else this.event('click');} toBlob(fn,mime){assert.equal(this.width,1600);assert.equal(this.height,1000);assert.equal(mime,'image/png');fn(exportFails?null:new Blob(['png-fixture'],{type:mime}));}
 }
 for(const [,tag,id] of fs.readFileSync('index.html','utf8').matchAll(/<(\w+)\b[^>]*\bid="([^"]+)"/g))ids.set(id,new El(tag));
 const el=id=>{assert.ok(ids.has(id),id);return ids.get(id)};
 const tide=new El('button');tide.dataset.preset='tide';
 globalThis.document={querySelector:s=>s==='dialog[open]'?(ids.get('help-dialog')?.open?ids.get('help-dialog'):null):el(s.slice(1)),querySelectorAll:s=>s==='[data-preset]'?[tide]:[],createElement:t=>new El(t),addEventListener(k,fn){docEvents[k]=fn;}};
 const {preset}=await import('../src/model.js');
 globalThis.confirm=()=>allowReplace;
 const saved=process.env.FLUXGROVE_BOOT==='blank'?JSON.stringify(preset('blank')):process.env.FLUXGROVE_BOOT==='damaged'?'{damaged':null;
 globalThis.localStorage={getItem:()=>saved,setItem(k,v){pending.push([k,JSON.parse(v)]);}};
 globalThis.requestAnimationFrame=fn=>raf.push(fn);
 globalThis.ResizeObserver=class{constructor(callback){resize=callback;}observe(n){assert.equal(n,el('scene'));}};
 globalThis.devicePixelRatio=1;
 el('scene').width=400;el('scene').height=240;
 await import('../src/app.js');
 assert.equal(el('undo').disabled,true);
 if(process.env.FLUXGROVE_BOOT==='blank')assert.match(el('node-status').textContent,/^1 operator ·/);
 else if(process.env.FLUXGROVE_BOOT==='damaged')assert.match(el('status').textContent,/Autosave could not be restored/);
 else assert.equal(el('scene-title').textContent,'Ember bloom');
 tide.event('click');
 const original=el('scene-title').textContent;
 assert.equal(original,'Tidal threads');
 assert.ok(el('nodes').children.length>1);
 tide.event('click'); // Decline replacing the current recipe.
 assert.equal(el('scene-title').textContent,original);
 assert.match(el('point-count').textContent,/\d points$/);
 el('project-title').value='  Night Orchard  ';el('project-title').event('change');
 assert.equal(el('scene-title').textContent,'Night Orchard');
 el('undo').event('click');assert.equal(el('scene-title').textContent,original);
 el('redo').event('click');assert.equal(el('scene-title').textContent,'Night Orchard');
 el('frame').value='240';el('frame').event('input');
 el('play').event('click');assert.equal(el('play').attrs['aria-pressed'],'true');
 globalThis.devicePixelRatio=undefined;
 raf.shift()(100);assert.equal(el('frame-output').textContent,'000');
 raf.shift()(101);assert.equal(el('frame-output').textContent,'000','an early frame does not advance playback');
 el('play').event('click');assert.equal(el('play').attrs['aria-pressed'],'false');
 await new Promise(resolve=>setTimeout(resolve,300));
 const scene=el('scene');
 scene.event('pointerup'); // pointer left before a drag started
 globalThis.devicePixelRatio=undefined;resize();assert.equal(scene.width,400);assert.equal(scene.height,240);
 raf.shift()(105); // immediately after size redraw, no additional render
 globalThis.devicePixelRatio=2;resize();assert.equal(scene.width,800);
 scene.event('pointermove',{clientX:10,clientY:20});
 scene.event('pointerdown',{clientX:10,clientY:20,pointerId:7});
 assert.equal(scene.focused,true);assert.equal(scene.captured,7);
 scene.event('pointermove',{clientX:60,clientY:500});
 scene.event('lostpointercapture');
 let prevented=0;
 const preventDefault=()=>prevented++;
 scene.event('wheel',{deltaY:-2000,preventDefault});
 scene.event('keydown',{key:'q',preventDefault});
 assert.equal(prevented,1);
 await new Promise(resolve=>setTimeout(resolve,300));
 const changed=pending.at(-1)[1].camera;
 assert.equal(changed.pitch,1.2);assert.equal(changed.zoom,2.5);
 assert.ok(Math.abs(changed.yaw-1.02)<1e-9);
 for(const key of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'])scene.event('keydown',{key,preventDefault});
 assert.equal(prevented,9);
 await new Promise(resolve=>setTimeout(resolve,300));
 assert.deepEqual(pending.at(-1)[1].camera,{yaw:.62,pitch:.34,zoom:1});
 const getNodes=()=>el('nodes').children.filter(n=>n.dataset.id);
 const count=getNodes().length;
 el('add').event('click');
 assert.equal(el('operator-dialog').open,true);
 el('operator-options').children[0].event('click');
 assert.equal(el('operator-dialog').open,false);
 assert.equal(getNodes().length,count+1);
 const added=getNodes().at(-1).dataset.id;
 el('bypass').event('click');
 assert.match(getNodes().at(-1).attrs['aria-label'],/bypassed/);
 el('earlier').event('click');
 assert.equal(getNodes().at(-2).dataset.id,added);
 el('later').event('click');
 assert.equal(getNodes().at(-1).dataset.id,added);
 el('remove').event('click');
 assert.equal(getNodes().length,count);
 el('undo').event('click');
 assert.equal(getNodes().at(-1).dataset.id,added);
 el('redo').event('click');
 assert.equal(getNodes().length,count);
 getNodes()[0].event('click');
 assert.equal(getNodes()[0].attrs['aria-pressed'],'true');
 const shape=el('inspector').children.find(n=>n.tag==='select');
 assert.equal(shape.children.length,4);
 shape.value='grid';shape.event('change');
 assert.match(getNodes()[0].innerHTML,/grid/);
 assert.equal(pending.at(-1)[1].title,'Night Orchard');assert.equal(pending.at(-1)[1].frame,0);
 const file=el('file'), fixture=structuredClone(pending.at(-1)[1]);
 file.files=[];await file.event('change');
 file.files=[{size:512001}];await file.event('change');
 assert.match(el('status').textContent,/smaller than 500 KB/);
 file.files=[{size:3,text:async()=>'{?}'}];await file.event('change');
 assert.match(el('status').textContent,/not valid JSON/);
 assert.equal(file.value,'');
 fixture.title='Imported Orchard';
 file.files=[{size:200,text:async()=>JSON.stringify(fixture)}];
 globalThis.confirm=()=>false;
 await file.event('change');assert.equal(el('scene-title').textContent,'Night Orchard');
 globalThis.confirm=()=>true;
 await file.event('change');assert.equal(el('scene-title').textContent,'Imported Orchard');
 assert.match(el('status').textContent,/Project opened/);
 const timer=globalThis.setTimeout;
 globalThis.setTimeout=(fn,ms,...args)=>timer(fn,ms===20000?1:ms,...args);
 const url=URL.createObjectURL;URL.createObjectURL=blob=>{blobs.push(blob);return url(blob);};
 try{
  let shortcutPrevented=false;
  docEvents.keydown({key:'s',target:scene,ctrlKey:true,preventDefault(){shortcutPrevented=true;}});
  assert.equal(shortcutPrevented,true);
  assert.equal(downloads.at(-1),'imported-orchard.fluxgrove');
  assert.equal(JSON.parse(await blobs.at(-1).text()).title,'Imported Orchard');
  el('grid').event('click'); assert.equal(el('grid').attrs['aria-pressed'],'false');
  el('export').event('click');assert.equal(downloads.at(-1),'imported-orchard-000.png');
  assert.equal(blobs.at(-1).type,'image/png');
  exportFails=true;el('export').event('click');
  assert.match(el('status').textContent,/PNG export failed/);
  assert.equal(downloads.length,2);
  el('project-title').value='🌱';el('project-title').event('change');
  el('save').event('click');assert.equal(downloads.at(-1),'fluxgrove-study.fluxgrove');
  el('undo').event('click');
 }finally{URL.createObjectURL=url;globalThis.setTimeout=timer;}
 assert.equal(file.value,'');
 const size=el('point-size'), oldSize=Number(size.value);
 size.event('pointerdown');size.event('blur');
 assert.equal(Number(size.value),oldSize);
 size.event('keydown');size.value='4.5';size.event('input');
 assert.equal(el('size-output').textContent,'4.5');
 size.event('change');el('undo').event('click');assert.equal(Number(size.value),oldSize);
 el('redo').event('click');assert.equal(Number(size.value),4.5);
 const field=el('inspector').children.find(n=>n.className==='range-field');
 assert.ok(field);
 const input=field.querySelector('input');
 input.event('pointerdown');input.value='160';input.event('input');
 assert.equal(field.querySelector('output').textContent,'160');
 input.event('change');
 assert.equal(el('undo').disabled,false);
 el('palette').value='ember';el('palette').event('change');
 assert.equal(el('palette').value,'ember');
 el('project-title').value='  ';el('project-title').event('change');
 assert.equal(el('scene-title').textContent,'Untitled study');
 const key=(key,target,extra={})=>{
  let prevented=false;docEvents.keydown({key,target,preventDefault(){prevented=true},...extra});return prevented;
 };

 assert.equal(key('z',el('project-title'),{ctrlKey:true}),false);
 assert.equal(key('z',scene,{metaKey:true}),true);
 assert.equal(el('scene-title').textContent,'Imported Orchard');
 assert.equal(key('z',scene,{ctrlKey:true,shiftKey:true}),true);
 assert.equal(el('scene-title').textContent,'Untitled study');
 assert.equal(key(' ',el('play'),{code:'Space'}),false);
 assert.equal(key(' ',scene,{code:'Space'}),true);
 assert.equal(el('play').attrs['aria-pressed'],'true');
 el('help').event('click');
 assert.equal(key(' ',scene,{code:'Space'}),false);
 el('help-dialog').close();
 assert.equal(key(' ',scene,{code:'Space'}),true);
 assert.equal(el('play').attrs['aria-pressed'],'false');
 globalThis.confirm=()=>false;el('new').event('click');
 assert.equal(el('scene-title').textContent,'Untitled study');
 globalThis.confirm=()=>true;el('new').event('click');
 assert.match(el('node-status').textContent,/^1 operator ·/);
 const add=el('operator-options').children[0];
 for(let count=1;count<12;count++){el('add').event('click');add.event('click');}
 assert.equal(el('add').disabled,true);
 add.event('click');
 assert.match(el('node-status').textContent,/^12 operators ·/);
 el('undo').event('click');
 assert.match(el('node-status').textContent,/^11 operators ·/);
 assert.equal(getNodes()[0].attrs['aria-pressed'],'true','undo selects the source if the active operator no longer exists');
 globalThis.localStorage.setItem=()=>{throw Error('storage quota')};
 await new Promise(resolve=>setTimeout(resolve,300));
 assert.match(el('status').textContent,/autosave unavailable/);
});
