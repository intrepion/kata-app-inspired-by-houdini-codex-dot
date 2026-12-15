import test from 'node:test';import assert from 'node:assert/strict';
import {preset,node,validateProject,generate,clone,History,moveNode,random} from '../src/model.js';
import {colorAt,projectPoint} from '../src/renderer.js';
test('all four presets validate and generate finite points',()=>{for(const key of ['ember','tide','orchid','blank']){const p=validateProject(preset(key)),points=generate(p);assert.equal(points.length,p.nodes[0].params.count);assert.ok(points.every(p=>[p.x,p.y,p.z].every(Number.isFinite)));}});
test('seeded generation is repeatable',()=>{const p=preset();assert.deepEqual(generate(p),generate(p));});
test('changing seed changes source',()=>{const p=preset();const a=generate(p);p.nodes[0].params.seed++;assert.notDeepEqual(generate(p),a);});
test('time affects deformations',()=>{const p=preset();assert.notDeepEqual(generate(p,0),generate(p,60));});
test('bypassed operator passes input unchanged',()=>{const p=preset('blank');p.nodes.push(node('noise'));p.nodes[1].enabled=false;const a=generate(p);p.nodes.pop();assert.deepEqual(generate(p),a);});
test('order changes geometry',()=>{const p=preset('blank');p.nodes.push(node('noise'),node('twist'));const a=generate(p);moveNode(p,p.nodes[2].id,-1);assert.notDeepEqual(generate(p),a);});
test('source cannot move or be crossed',()=>{const p=preset();assert.equal(moveNode(p,p.nodes[0].id,1),false);assert.equal(moveNode(p,p.nodes[1].id,-1),false);assert.equal(moveNode(p,p.nodes.at(-1).id,1),false);});
test('unknown format and version rejected',()=>{assert.throws(()=>validateProject({}));const p=preset();p.version=99;assert.throws(()=>validateProject(p));});
test('empty, excessive, and misplaced source chains rejected',()=>{const p=preset();p.nodes=[];assert.throws(()=>validateProject(p));p.nodes=Array.from({length:13},()=>node('source'));assert.throws(()=>validateProject(p));p.nodes=[node('noise')];assert.throws(()=>validateProject(p));p.nodes=[node('source'),node('source')];assert.throws(()=>validateProject(p));});
test('unknown node and prototype keys rejected',()=>{const p=preset();p.nodes.push({type:'constructor'});assert.throws(()=>validateProject(p));p.nodes.at(-1).type='__proto__';assert.throws(()=>validateProject(p));});
test('numbers clamped and nonfinite values reset',()=>{const p=preset();p.nodes[0].params.count=1e9;p.nodes[0].params.radius=Infinity;p.camera.zoom=1e99;p.pointSize=-50;const q=validateProject(p);assert.equal(q.nodes[0].params.count,7000);assert.equal(q.nodes[0].params.radius,1);assert.equal(q.camera.zoom,2.5);assert.equal(q.pointSize,.5);});
test('source remains enabled and count is integer',()=>{const p=preset();p.nodes[0].enabled=false;p.nodes[0].params.count=500.9;const q=validateProject(p);assert.equal(q.nodes[0].enabled,true);assert.equal(q.nodes[0].params.count,501);});
test('project serializes and round-trips exactly',()=>{const p=preset();assert.deepEqual(validateProject(JSON.parse(JSON.stringify(p))),p);});
test('duplicate and unsafe IDs are replaced',()=>{const p=preset();p.nodes[1].id=p.nodes[0].id;p.nodes[2].id='<script>';const q=validateProject(p);assert.equal(new Set(q.nodes.map(n=>n.id)).size,q.nodes.length);assert.ok(q.nodes.every(n=>/^[a-zA-Z0-9-]+$/.test(n.id)));});
test('all source shapes finite',()=>{for(const shape of ['torus','sphere','helix','grid']){const p=preset('blank');p.nodes[0].params.shape=shape;assert.ok(generate(p).every(p=>[p.x,p.y,p.z].every(Number.isFinite)));}});
test('history supports undo redo and branching',()=>{const h=new History(),a=preset(),b=clone(a);b.title='Edited';h.push(a);assert.equal(h.undo(b).title,a.title);assert.equal(h.redo(a).title,'Edited');h.undo(b);h.push(a);assert.equal(h.future.length,0);});
test('history is bounded and snapshots independent',()=>{const h=new History(2),p=preset();h.push(p);p.title='Changed';h.push(p);h.push(p);assert.equal(h.past.length,2);p.title='Again';assert.equal(h.past[0].title,'Changed');});
test('palettes interpolate to valid color',()=>{assert.match(colorAt('ember',.5),/^rgb\(\d+,\d+,\d+\)$/);assert.match(colorAt('invalid',2),/^rgb/);});
test('camera projection is finite and center maps to center',()=>{const c={yaw:0,pitch:0,zoom:1};assert.deepEqual(projectPoint({x:0,y:0,z:0},c,1000,600),{x:500,y:306,z:0});});
test('random generator stable and in range',()=>{const a=random(12),b=random(12);for(let i=0;i<100;i++){const n=a();assert.equal(n,b());assert.ok(n>=0&&n<1);}});

test('opening a minimal study restores usable defaults for omitted editor settings',()=>{
 const minimal={format:'fluxgrove',version:1,nodes:[{id:'source-static',type:'source'}]};
 const study=validateProject(minimal);
 assert.equal(study.title,'Untitled study');
 assert.equal(study.palette,'ember');
 assert.deepEqual(study.camera,{yaw:.62,pitch:.34,zoom:1});
 assert.equal(study.nodes[0].params.shape,'torus');
 assert.ok(study.nodes[0].enabled);
 assert.ok(generate(study).length>0);
});
test('undo and redo leave a study alone when their stacks are empty',()=>{
 const study=preset('tide'), history=new History();
 assert.equal(history.undo(study),study);
 assert.equal(history.redo(study),study);
 assert.deepEqual(history.past,[]);
 assert.deepEqual(history.future,[]);
});

test('gather contracts or expands horizontal coordinates without moving height',()=>{
 const original=preset('blank'),plain=generate(original,0);
 for(const amount of [-.5,.5]){
  const changed={...original,nodes:[...original.nodes,node('attract',{amount})]};
  const result=generate(changed,0);
  const factor=1-amount*.7;
  for(let i=0;i<8;i++){
   assert.equal(result[i].x,plain[i].x*factor);
   assert.equal(result[i].y,plain[i].y);
   assert.equal(result[i].z,plain[i].z*factor);
  }
 }
});
