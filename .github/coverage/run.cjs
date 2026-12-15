const fs=require('node:fs'),p=require('node:path'),ts=require('typescript'),{createInstrumenter}=require('istanbul-lib-instrument'),cov=require('istanbul-lib-coverage'),cp=require('node:child_process'),a=require('node:assert/strict');
const base=p.resolve(__dirname,'../..'), w=fs.mkdtempSync(p.join(require('node:os').tmpdir(),'fluxgrove-authored-'));
try{
fs.mkdirSync(p.join(w,'src'));fs.mkdirSync(p.join(w,'tests'));
fs.copyFileSync(p.join(base,'package.json'),p.join(w,'package.json'));
const maps={};
for(const name of ['src/app.ts','src/model.ts','src/renderer.ts','server.mjs']){
 const i=createInstrumenter({esModules:true,parserPlugins:name.endsWith('.ts')?['typescript']:[],coverageGlobalScope:'globalThis',coverageGlobalScopeFunc:false});
 const raw=i.instrumentSync(fs.readFileSync(p.join(base,name),'utf8'),name);maps[name]=i.lastFileCoverage();
 let out=raw;
 if(name.endsWith('.ts')){const r=ts.transpileModule(raw,{fileName:name,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});a.ok(!r.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error));out=r.outputText;}
 fs.writeFileSync(p.join(w,name.replace(/\.ts$/,'.js')),out);
}
const shipped=fs.readFileSync(p.join(base,'tests/model.test.mjs'),'utf8');
fs.writeFileSync(p.join(w,'tests/model.test.mjs'),shipped+"\nimport {after} from 'node:test';import fs from 'node:fs';after(()=>fs.writeFileSync('hits.json',JSON.stringify(globalThis.__coverage__??{})));\n");
cp.execFileSync(process.execPath,['--test','tests/model.test.mjs'],{cwd:w,stdio:'inherit'});
for(const f of ['index.html','styles.css','LICENSE'])fs.copyFileSync(p.join(base,f),p.join(w,f));
fs.copyFileSync(p.join(__dirname,'preview.private.test.mjs'),p.join(w,'tests/preview.private.test.mjs'));
const previewRuns=[];
for(const mode of ['flags','environment','default']){
 cp.execFileSync(process.execPath,['--test','tests/preview.private.test.mjs'],{cwd:w,stdio:'inherit',env:{...process.env,FLUXGROVE_SERVER:mode}});
 previewRuns.push(JSON.parse(fs.readFileSync(p.join(w,'server-hits.json'),'utf8')));
}
const renderer=fs.readFileSync(p.join(__dirname,'renderer.private.test.mjs'),'utf8');
fs.writeFileSync(p.join(w,'tests/renderer.private.test.mjs'),renderer+"\nimport {after} from 'node:test';import fs from 'node:fs';after(()=>fs.writeFileSync('render-hits.json',JSON.stringify(globalThis.__coverage__??{})));\n");
cp.execFileSync(process.execPath,['--test','tests/renderer.private.test.mjs'],{cwd:w,stdio:'inherit'});
const map=cov.createCoverageMap(maps);
for(const hit of [JSON.parse(fs.readFileSync(p.join(w,'hits.json'),'utf8')),...previewRuns]){
 for(const [n,row] of Object.entries(hit))for(const k of ['statementMap','fnMap','branchMap'])a.deepEqual(row[k],JSON.parse(JSON.stringify(maps[n][k])));
 map.merge(hit);
}
const rend=JSON.parse(fs.readFileSync(p.join(w,'render-hits.json'),'utf8'));for(const [n,row] of Object.entries(rend))for(const k of ['statementMap','fnMap','branchMap'])a.deepEqual(row[k],JSON.parse(JSON.stringify(maps[n][k])));map.merge(rend);
const editor=fs.readFileSync(p.join(__dirname,'editor-shortcuts.private.test.mjs'),'utf8');
fs.writeFileSync(p.join(w,'tests/editor.private.test.mjs'),editor+"\nimport {after} from 'node:test';after(()=>fs.writeFileSync('editor-hits.json',JSON.stringify(globalThis.__coverage__??{})));\n");
for(const boot of ['empty','damaged','blank']){
 cp.execFileSync(process.execPath,['--test','tests/editor.private.test.mjs'],{cwd:w,stdio:'inherit',env:{...process.env,FLUXGROVE_BOOT:boot}});
 const edits=JSON.parse(fs.readFileSync(p.join(w,'editor-hits.json'),'utf8'));
 for(const [n,row] of Object.entries(edits))for(const k of ['statementMap','fnMap','branchMap'])a.deepEqual(row[k],JSON.parse(JSON.stringify(maps[n][k])));
 map.merge(edits);
}
const totals=map.getCoverageSummary().toJSON(), perFile=Object.fromEntries(map.files().map(n=>[n,map.fileCoverageFor(n).toSummary().toJSON()]));
fs.writeFileSync(p.join(w,'report.private.json'),JSON.stringify({totals,perFile},null,2)+'\n');
console.log('TOTAL measured '+totals.lines.covered+'/'+totals.lines.total+' '+totals.branches.covered+'/'+totals.branches.total);
const details=process.env.FLUXGROVE_COVERAGE_DETAILS;
if(details)fs.writeFileSync(details,JSON.stringify(map.toJSON(),null,2)+'\n');

}finally{fs.rmSync(w,{recursive:true,force:true});}
