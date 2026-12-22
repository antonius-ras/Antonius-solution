import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const base=fileURLToPath(new URL('./',import.meta.url))
const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url))
function fixture(t){
  const dir=fs.mkdtempSync(path.join(base,'.run-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const file=f=>path.join(dir,f)
  function call(code,...args){
    const r=spawnSync(process.execPath,[cli,...args],{cwd:dir,encoding:'utf8'})
    assert.equal(r.status,code,[...args,r.stderr,r.stdout].join(' '))
    return r.stdout
  }
  return {file,ok:(...args)=>call(0,...args),bad:(...args)=>call(2,...args),call,
    write:(f,s)=>fs.writeFileSync(file(f),s),read:f=>fs.readFileSync(file(f),'utf8')}
}
test('initialize twice, preserve project work, progress and checkpoint',t=>{
  const {write,read,ok,call,bad}=fixture(t)
  call(1,'check');write('AGENTS.md','manual')
  assert.equal(JSON.parse(ok('init')).created.length,4)
  assert.equal(JSON.parse(ok('init')).created.length,0)
  assert.equal(read('AGENTS.md'),'manual')
  ok('check');ok('checkpoint','T004 รอทดสอบ')
  ok('progress','UPD-1','T004','แก้ API')
  bad('progress','UPD-1','T004','duplicate')
  assert.match(ok('history'),/แก้ API/)
  assert.match(ok('status'),/รอทดสอบ/)
  bad('checkpoint','password=sampletext')
})
test('index dependencies, refresh only changed sections and preserve notes',t=>{
  const {ok,call,write,read}=fixture(t)
  ok('init');write('Button.tsx','export function Button(){}')
  write('page.ts',"import {Button} from './Button'; app.get('/hello', f)")
  write('auth.test.py','def test_user(): pass')
  write('package.json','{"dependencies":{"example":"1.2.3"}}')
  call(1,'registry','check')
  ok('registry','update');ok('registry','check')
  assert.deepEqual(JSON.parse(ok('registry','rebuild')).updated,[])
  assert.match(read('docs/Main_Design.md'),/page.ts/)
  assert.match(read('docs/Main_Architecture.md'),/GET \/hello/)
  assert.match(read('docs/Main_Architecture.md'),/example 1.2.3/)
  assert.match(read('docs/Main_Progress.md'),/test_user/)
  write('page.ts','const changed=1')
  call(1,'registry','check')
})
test('patch adds, deletes, edits and refuses changed post-images',t=>{
  const {ok,bad,write,read,file}=fixture(t)
  write('a.ts','ก่อนเดิม\n');write('delete.py','before')
  ok('patch','begin','UPD-01','a.ts','new.go','delete.py')
  write('a.ts','ก่อนใหม่\n');write('new.go','new');fs.unlinkSync(file('delete.py'))
  ok('patch','save','UPD-01');ok('patch','preview','UPD-01')
  bad('patch','restore','UPD-01')
  write('new.go','other');bad('patch','restore','UPD-01','--confirm')
  assert.equal(read('a.ts'),'ก่อนใหม่\n')
  write('new.go','new');ok('patch','restore','UPD-01','--confirm')
  assert.equal(read('a.ts'),'ก่อนเดิม\n');assert.equal(read('delete.py'),'before')
  assert.ok(!fs.existsSync(file('new.go')))
})
test('reject traversal, credentials, malformed options and unsafe links',t=>{
  const {ok,bad,file,write}=fixture(t)
  bad('patch','begin','UPD-2','../test.ts')
  bad('patch','begin','UPD-2','.env')
  write('x.ts','const password="sample"')
  bad('patch','begin','UPD-2','x.ts')
  if(process.platform!=='win32'){
    fs.symlinkSync('x.ts',file('alias.ts'));bad('patch','begin','UPD-2','alias.ts')
  }
  ok('config');fs.mkdirSync(file('.project'))
  write('.project/config.json','{"overrides":{"parallel":false}}')
  assert.equal(JSON.parse(ok('config')).settings.parallel,false)
  write('.project/config.json','{"overrides":{"maxAgents":-2}}')
  bad('config')
})

test('upgrade legacy documents, preserve notes and refuse malformed sections',t=>{
  const {ok,bad,read,write,call}=fixture(t)
  ok('init')
  const f='docs/Main_Progress.md'
  write(f,'# Existing\r\nT004 รอตรวจ\r\n')
  call(1,'check')
  assert.match(ok('migrate'),/preview/)
  assert.equal(read(f),'# Existing\r\nT004 รอตรวจ\r\n')
  ok('checkpoint','T004 waiting')
  ok('registry','update')
  assert.ok(read(f).startsWith('# Existing\r\nT004 รอตรวจ\r\n'))
  ok('check')
  write(f,read(f)+'<!-- aw:current -->')
  const unchanged=read(f)
  bad('checkpoint','T005')
  bad('migrate','--confirm')
  assert.equal(read(f),unchanged)
})

test('registry resolves TS paths, inline props, variants and literal Fastify route arrays',t=>{
  const {ok,write,read,file}=fixture(t)
  ok('init')
  fs.mkdirSync(file('src/components'),{recursive:true})
  write('tsconfig.json','{ // aliases\n"compilerOptions":{"paths":{"@/*":["src/*"],"~/*":["src/components/*"],},},}')
  write('src/components/Button.tsx','export function Button({kind}:{kind:"small" | "wide", disabled?:boolean}){}')
  write('src/Page.tsx','import {Button} from "@/components/Button"')
  write('src/Page2.tsx','import Button from "~/Button"')
  write('src/routes.ts','// app.get("/fake")\nfastify.route({schema:{},method:["POST","PUT"],url:"/session",handler})')
  const run=(mode='update')=>JSON.parse(ok('registry',mode))
  assert.equal(run().parsed,4)
  const button=read('docs/Main_Design.md').split('\n').find(x=>x.startsWith('| src/components/Button.tsx'))
  assert.match(button,/kind=small\/wide/)
  assert.match(button,/disabled\?/)
  assert.match(button,/Page\.tsx.*Page2\.tsx/)
  const arch=read('docs/Main_Architecture.md')
  assert.match(arch,/POST \/session, PUT \/session/)
  assert.doesNotMatch(arch,/fake/)
  assert.equal(run().reused,4)
  write('src/routes.ts','fastify.route({method:"GET",url:"/users"})')
  assert.equal(run().parsed,1)
  fs.unlinkSync(file('src/Page2.tsx'))
  assert.equal(run().reused,3)
  assert.doesNotMatch(read('docs/Main_Design.md'),/Page2/)
  assert.equal(run('rebuild').parsed,3)
  ok('registry','check')
})

test('lock versions and drift without printing package script bodies',t=>{
  const {ok,write,read}=fixture(t)
  ok('init')
  write('package.json',JSON.stringify({scripts:{dev:'hidden script body'},dependencies:{sample:'^1.0.0'}}))
  write('package-lock.json',JSON.stringify({packages:{'':{dependencies:{sample:'^1.1.0'}},'node_modules/sample':{version:'1.1.2'}}}))
  const report=JSON.parse(ok('dependencies'))
  assert.equal(report.issues.length,1)
  assert.equal(report.packages[0].version,'1.1.2')
  ok('registry','update')
  assert.match(read('docs/Main_Architecture.md'),/sample 1.1.2/)
  assert.doesNotMatch(read('docs/Main_Architecture.md'),/hidden script body/)
})

test('finish updates current and history and patch events preserve task IDs',t=>{
  const {ok,write,read,bad}=fixture(t)
  ok('init')
  write('app.ts','const x = 0')
  ok('patch','begin','UPD-0001','app.ts')
  write('app.ts','const x = 1')
  ok('patch','save','UPD-0001')
  const receipt=JSON.parse(ok('finish','auto','T001','Ready for Review'))
  assert.equal(receipt.id,'UPD-0001')
  assert.match(ok('status'),/T001.*Ready for Review/)
  assert.match(ok('history'),/Patch saved/)
  bad('progress','UPD-0001','T001','duplicate')
  ok('patch','restore','UPD-0001','--confirm')
  assert.match(ok('history'),/Rollback UPD-0001/)
  assert.match(ok('status'),/Rollback UPD-0001/)
  assert.doesNotMatch(ok('status'),/Ready for Review/)
  assert.equal(JSON.parse(ok('resume')).action,'verify-rollback')
  assert.equal(read('app.ts'),'const x = 0')
})

test('nested config, explicit preferences, fixed safety and migration',t=>{
  const {ok,bad,write,file,read}=fixture(t)
  ok('init');fs.mkdirSync(file('.project'))
  const config='.project/config.json'
  write(config,JSON.stringify({profile:'enterprise',skillVersion:'1.0.0',overrides:{testing:{browserTesting:false},fileSize:{component:240}}}))
  const current=()=>JSON.parse(ok('config'))
  assert.ok(current().reviewVersion)
  assert.equal(current().settings.fileSize.component,240)
  assert.equal(current().settings.fileSize.hook,200)
  ok('migrate','version','--confirm')
  assert.equal(current().reviewVersion,false)
  assert.equal(JSON.parse(read(config)).profile,'enterprise')
  assert.deepEqual(JSON.parse(ok('migrate','--confirm')).files,[])
  bad('preferences','set','git.autoPush','true','--confirm')
  bad('preferences','set','density','compact')
  ok('preferences','set','density','compact','--confirm')
  assert.equal(current().settings.density,'compact')
  ok('preferences','remove','density','--confirm')
  assert.equal(current().settings.density,'adaptive')
  assert.equal(JSON.parse(ok('preferences','history')).length,2)
})

test('platform instructions only written on confirmation, reapply is safe',t=>{
  const {ok,file,read,write}=fixture(t)
  write('CLAUDE.md','Keep this')
  for(const name of ['codex','opencode','claude-code','cursor','generic']){
    const report=JSON.parse(ok('platform',name))
    if(name==='codex')assert.ok(!fs.existsSync(file(report.file)))
    ok('platform',name,'--confirm')
    const existing=read(report.file)
    ok('platform',name,'--confirm')
    assert.equal(existing,read(report.file))
    assert.match(existing,/antonius-solution/i)
  }
  assert.ok(read('CLAUDE.md').startsWith('Keep this'))
})

test('read local git changes without staging or copying private paths and contents',t=>{
  const {ok,file,write}=fixture(t)
  const git=(...args)=>spawnSync('git',args,{cwd:path.dirname(file('index.js')),encoding:'utf8'})
  const setup=git('init','-q')
  if(setup.error?.code==='ENOENT')return t.skip('Git unavailable')
  assert.equal(setup.status,0)
  ok('init')
  write('.env','sample-private-value')
  write('hello.ts','sample-source-content')
  ok('progress','auto','T020','changed one file')
  const history=ok('history')
  assert.match(history,/\?\? hello\.ts/)
  assert.doesNotMatch(history,/\.env|sample-private-value|sample-source-content/)
  assert.equal(git('ls-files').stdout,'')
})

test('ignores computed routes and comments and reads interface variants',async()=>{
  const {analyze}=await import('../adapters/javascript.mjs')
  const report=analyze('/* app.get("/ignore") */ server.route({method:"GET",url:dynamic}); interface Props { size?: "sm" | "lg"; }')
  assert.deepEqual(report.routes,[])
  assert.deepEqual(report.props,['size?=sm/lg'])
})

test('warehouse planning survives new sessions and answers bind to one question',t=>{
  const {ok,bad,read}=fixture(t)
  const resume=()=>JSON.parse(ok('resume'))
  const ask=(id,q,a,b)=>JSON.parse(ok('decision','ask',id,q,'B','ตรวจย้อนหลังได้',a,b))
  const answer=(p,choice)=>JSON.parse(ok('decision','answer',p.id,choice,p.revision,'--confirm'))
  assert.equal(resume().missing.length,5)
  ok('init')
  assert.equal(resume().action,'plan')
  const first=ask('D-01','ต้องอนุมัติก่อนจ่ายไหม','จ่ายทันที','อนุมัติก่อนจ่าย').pending
  assert.deepEqual(resume().pending,first)
  assert.equal(resume().action,'ask')
  bad('decision','ask','D-02','คำถาม','B','เหตุผล','ทางหนึ่ง','ทางสอง')
  bad('decision','answer','D-01','B',first.revision)
  bad('decision','answer','D-02','B',first.revision,'--confirm')
  bad('decision','answer','D-01','C',first.revision,'--confirm')
  bad('decision','answer','D-01','b','outdated','--confirm')
  assert.equal(answer(first,'b').status,'Confirmed B')
  bad('decision','answer','D-01','a',first.revision,'--confirm')
  const second=ask('D-02','กันสินค้าเมื่อใด','ไม่กัน','ตอนอนุมัติ').pending
  answer(second,'B')
  const third=ask('D-03','นับได้ 96 จาก 100 ใครอนุมัติ','ปรับทันที','ให้คนอื่นอนุมัติ').pending
  const fresh=resume()
  assert.deepEqual(fresh.pending,third)
  assert.deepEqual(fresh.recentDecisions.map(d=>[d.id,d.choice]),[['D-01','B'],['D-02','B']])
  assert.deepEqual(fresh.recentDecisions.map(d=>d.selected),['อนุมัติก่อนจ่าย','ตอนอนุมัติ'])
  assert.match(read('docs/Main_Plan.md'),/D-02 .*Confirmed B/)
  assert.match(ok('history'),/Decision D-03 · Pending/)
  assert.equal((ok('history').match(/^### EVT-/gm)??[]).length,5)
  assert.equal(fresh.action,'ask')
  assert.doesNotMatch(ok('resume'),/HISTORY|node_modules|In Progress/)
})

for(const [style,eol] of [['LF','\n'],['CRLF','\r\n']]){
  test('decisions preserve '+style+' and manual prose and stop on edited or missing receipts',t=>{
    const {ok,read,write,bad}=fixture(t)
    ok('init')
    const plan='docs/Main_Plan.md', progress='docs/Main_Progress.md'
    const note='เจ้าของเขียนไว้'+eol
    for(const file of [plan,progress]){
      write(file,read(file).replace(/\r?\n/g,eol)+note)
    }
    function assertPreserved(){
      for(const file of [plan,progress]){
        const actual=read(file)
        assert.ok(actual.endsWith(note),file)
        assert.doesNotMatch(actual.split(eol).join(''),/[\r\n]/,file)
      }
    }
    const before=read(progress)
    const ask=['decision','ask','D-07','เลือกวิธี','C','เหตุผล','หนึ่ง','สอง','สาม']
    const {pending}=JSON.parse(ok(...ask))
    const after=read(plan),events=read(progress)
    assertPreserved()
    write(progress,before)
    assert.equal(JSON.parse(ok('resume')).inspectPlan,true)
    write(progress,events)
    write(plan,after.replace('สาม','เปลี่ยนแล้ว'))
    assert.equal(JSON.parse(ok('resume')).action,'inspect')
    bad('decision','answer','D-07','C',pending.revision,'--confirm')
    assert.equal(read(progress),events)
    write(plan,after)
    ok('decision','answer','D-07','c',pending.revision,'--confirm')
    bad(...ask)
    assert.match(read(plan),/Confirmed C/)
    assertPreserved()
    assert.equal(JSON.parse(ok('resume')).recentDecisions[0].choice,'C')
  })
}

test('invalid decision fields, malformed tables and non-planning gates preserve files',t=>{
  const {ok,read,write,bad}=fixture(t)
  ok('init')
  const plan='docs/Main_Plan.md', original=read(plan)
  const ask=['decision','ask','D-02','Question','B','Reason','one','two']
  for(const arg of ['x|y','<!-- aw:history -->','bad\nrow','api_key=samplevalue','one','x'.repeat(141)]){
    bad(...ask.slice(0,-1),arg)
  }
  bad('decision','ask','D-03','Question','C','why','one','two')
  assert.equal(read(plan),original)
  for(const extra of ['\n## DECISIONS\n','\n| D-02 | malformed |\n']){
    const changed=original.replace('## TASKS',extra+'## TASKS')
    write(plan,changed)
    assert.equal(JSON.parse(ok('resume')).inspectPlan,true)
    bad(...ask)
    assert.equal(read(plan),changed)
  }
  write(plan,original)
  ok('checkpoint','T001 Ready for Review · รอตรวจ')
  bad(...ask)
  assert.equal(read(plan),original)
})

test('resume respects gates, ignores unrelated prose and drops obsolete checkpoints',t=>{
  const {ok,bad,write,read}=fixture(t)
  ok('init')
  const resume=()=>JSON.parse(ok('resume'))
  ok('checkpoint','T001 In Progress · ระวังคำว่า Completed และ Blocked')
  assert.equal(resume().action,'verify-scope')
  for(const [status,action] of Object.entries({
    Testing:'verify-scope',Blocked:'report-blocker','Revision Required':'review-feedback',
    Completed:'stop',Cancelled:'stop','Ready for Review':'wait-review',Ambiguous:'inspect'
  })){
    ok('progress','auto','T001',status+' · ส่วนถัดไป')
    assert.equal(resume().action,action)
  }
  ok('checkpoint','T001 In Progress')
  ok('finish','auto','T001','Ready for Review · รอตรวจ')
  assert.doesNotMatch(ok('status'),/In Progress/)
  assert.equal(resume().action,'wait-review')
  const f='docs/Main_Progress.md'
  write(f,read(f).replace('<!-- /aw:current -->','Event EVT-0088 · Rollback UPD-0010 · a.ts\n<!-- /aw:current -->'))
  assert.equal(resume().action,'verify-rollback')
  write(f,read(f).replace('Rollback','password=sampletext'))
  bad('resume')
})

test('resume is bounded and read-only even with a long history and malformed source files',t=>{
  const {ok,file,read,write}=fixture(t)
  ok('init')
  const f='docs/Main_Progress.md'
  write(f,read(f).replace('<!-- aw:history -->','<!-- aw:history -->\n'+('archive-line\n'.repeat(40000))))
  write('package.json','invalid JSON')
  const before=read(f)
  const result=ok('resume')
  assert.ok(Buffer.byteLength(result)<500)
  assert.doesNotMatch(result,/archive-line/)
  assert.equal(read(f),before)
  assert.ok(!fs.existsSync(file('.project')))
  ok('checkpoint','T009 In Progress · '+'ย'.repeat(850))
  const response=JSON.parse(ok('resume'))
  assert.equal(response.action,'inspect')
  assert.ok(response.truncated)
  assert.equal(response.current.length,480)
})

for(const prior of ['1.1.0','1.2.0']){
  test('upgrade from '+prior+' previews changes without losing existing policy or legacy decisions',t=>{
    const {ok,read,write,file,bad}=fixture(t)
    ok('init')
    const version=JSON.parse(ok('config')).version
    const original='# Project instructions · Antonius-solution '+prior+'\r\nCustom project policy\r\n'
    write('AGENTS.md',original)
    fs.mkdirSync(file('.project'))
    write('.project/config.json',JSON.stringify({profile:'enterprise',skillVersion:prior,overrides:{parallel:false}}))
    const plan='docs/Main_Plan.md'
    write(plan,read(plan).replace('## TASKS','| D-01 | scope | A/B | B | ยืนยันแล้ว | — |\n## TASKS'))
    const resume=()=>JSON.parse(ok('resume'))
    assert.equal(resume().action,'preview-migration')
    assert.equal(resume().recentDecisions[0].id,'D-01')
    assert.equal(resume().overrides.parallel,false)
    bad('decision','ask','D-02','q','B','reason','one','two')
    ok('migrate','version')
    assert.equal(read('AGENTS.md'),original)
    ok('migrate','version','--confirm')
    assert.equal(read('AGENTS.md'),original.replace(prior,version))
    assert.equal(resume().action,'plan')
    assert.deepEqual(JSON.parse(ok('migrate','version','--confirm')).files,[])
    assert.equal(resume().profile,'enterprise')
    assert.equal(resume().version,version)
    assert.equal(JSON.parse(read('.project/config.json')).skillVersion,version)
  })
}

test('registry find limits matches, skips source scanning and a warm update preserves the cache',t=>{
  const {ok,read,write,file,bad}=fixture(t)
  ok('init')
  for(let i=0;i<10;i++)write('Button'+i+'.tsx','export function Button'+i+'() {}')
  ok('registry','update')
  const path='.project/registry.local.json'
  const before=fs.statSync(file(path),{bigint:true}).mtimeNs
  const warm=JSON.parse(ok('registry','update'))
  assert.deepEqual(warm.updated,[])
  assert.equal(warm.reused,10)
  assert.equal(fs.statSync(file(path),{bigint:true}).mtimeNs,before)
  const damaged=JSON.parse(read(path))
  damaged.entries['Button0.tsx'].info.imports=null
  write(path,JSON.stringify(damaged))
  assert.equal(JSON.parse(ok('registry','update')).parsed,1)
  write('package.json','invalid source to detect unexpected scans')
  const result=JSON.parse(ok('registry','find','button'))
  assert.equal(result.total,10)
  assert.equal(result.matches.length,8)
  assert.match(result.matches[0].row,/Button/)
  assert.equal(JSON.parse(ok('registry','find','[.*]')).total,0)
  bad('registry','find',' ')
  bad('registry','find','a','b')
})

test('measure resume output against status plus config for one pending warehouse decision',t=>{
  const {ok,write,read}=fixture(t)
  ok('init')
  const f='docs/Main_Progress.md'
  write(f,read(f).replace('<!-- aw:history -->','<!-- aw:history -->\n'+'previous updates\n'.repeat(30000)))
  ok('decision','ask','D-03','ใครปรับยอด','B','ตรวจสอบได้','แก้ทันที','รออนุมัติ')
  const iterations=process.env.ANTONIUS_BENCH==='1'?7:1
  const measure=fn=>{
    const times=[]
    let bytes
    for(let n=0;n<iterations;n++){
      const start=performance.now()
      bytes=Buffer.byteLength(fn())
      times.push(performance.now()-start)
    }
    return {bytes,medianMs:Math.round(times.sort((a,b)=>a-b)[Math.floor(iterations/2)])}
  }
  const pair=measure(()=>ok('status')+ok('config'))
  const single=measure(()=>ok('resume'))
  t.diagnostic(JSON.stringify({iterations,pair,single}))
  assert.ok(single.bytes<pair.bytes)
})

test('the installed distribution rejects writes via the CLI before any initialization',()=>{
  for(const cwd of [path.resolve(base,'../..'),path.resolve(base,'../../..')]){
    if(cwd===path.resolve(base,'../../..')&&!fs.existsSync(path.join(cwd,'START-TH.md')))continue
    const result=spawnSync(process.execPath,[cli,'checkpoint'],{cwd,encoding:'utf8'})
    assert.equal(result.status,2)
    assert.match(result.stderr,/Run from the target project/)
  }
})

test('invalid finish never writes generated tables or cache and successful finish preserves both sections',t=>{
  const {ok,bad,file,read,write}=fixture(t)
  ok('init')
  ok('progress','UPD-0010','T020','Testing')
  const docs=['Design','Architecture','Progress'].map(x=>'docs/Main_'+x+'.md')
  const before=docs.map(read)
  write('test_user.py','def test_can_login(): pass')
  write('app.ts','export function login(){}')
  bad('finish','UPD-0010','T020','Ready for Review')
  bad('finish','auto','T020','api_key=samplevalue')
  assert.deepEqual(docs.map(read),before)
  assert.ok(!fs.existsSync(file('.project')))
  const r=JSON.parse(ok('finish','auto','T020','Ready for Review · test only'))
  assert.equal(r.id,'UPD-0011')
  assert.match(read(docs[2]),/test_can_login/)
  assert.match(read(docs[2]),/### UPD-0011/)
  assert.equal(JSON.parse(ok('resume')).action,'wait-review')
  ok('registry','check')
})

test('resume does not follow project links or mutate legacy files and init validates before creating',t=>{
  const {ok,bad,read,write,file}=fixture(t)
  fs.mkdirSync(file('docs'))
  write('docs/Main_Progress.md','<!-- aw:current -->')
  bad('init')
  assert.ok(!fs.existsSync(file('AGENTS.md')))
  write('docs/Main_Progress.md','งานเก่า')
  ok('init')
  assert.equal(JSON.parse(ok('resume')).action,'preview-migration')
  assert.equal(read('docs/Main_Progress.md'),'งานเก่า')
  if(process.platform!=='win32'){
    fs.unlinkSync(file('docs/Main_Design.md'))
    fs.symlinkSync('Main_Plan.md',file('docs/Main_Design.md'))
    bad('resume')
  }
})

test('the actual answer wins over the recommendation and the answer cannot be replayed',t=>{
  const {ok,bad,read}=fixture(t)
  ok('init')
  const {pending}=JSON.parse(ok('decision','ask','D-01','สิทธิ์','B','ตรวจสอบได้','ปรับทันที','อนุมัติ'))
  ok('decision','answer','D-01','a',pending.revision,'--confirm')
  const r=JSON.parse(ok('resume'))
  assert.equal(r.recentDecisions[0].selected,'ปรับทันที')
  assert.equal(r.action,'plan')
  assert.equal(r.pending,undefined)
  const history=read('docs/Main_Progress.md')
  bad('decision','answer','D-01','b',pending.revision,'--confirm')
  assert.equal(read('docs/Main_Progress.md'),history)
  assert.match(history,/Confirmed A/)
})

test('skill metadata, instructions, project template and CLI agree on version and links',t=>{
  const {ok,read}=fixture(t)
  const home=path.resolve(base,'../..')
  const get=f=>fs.readFileSync(path.join(home,f),'utf8')
  const manifest=JSON.parse(get('manifest.json'))
  const skill=get(manifest.entry)
  for(const text of [skill,skill.replace(/\r?\n/g,'\n'),skill.replace(/\r?\n/g,'\r\n')]){
    const [start,name,description,end]=text.split(/\r?\n/,4)
    assert.equal(start,'---')
    assert.equal(name,'name: '+manifest.name)
    assert.match(description,/^description: \S/)
    assert.equal(end,'---')
  }
  assert.ok(skill.includes('· '+manifest.version))
  for(const [,ref] of skill.matchAll(/\]\((references\/[^)]+)\)/g))assert.ok(get(ref).length)
  for(const [,ref] of skill.matchAll(/\b([a-z][a-z-]+\.md)\b/g))assert.ok(get('references/'+ref).length)
  ok('init')
  assert.ok(read('AGENTS.md').includes('Antonius-solution '+manifest.version))
  assert.equal(JSON.parse(ok('resume')).version,manifest.version)
  assert.equal(JSON.parse(ok('check')).reviewVersion,false)
  assert.match(ok('help'),/decision answer/)
})

test('an OpenCode style installation link works with a spaced installation path',t=>{
  const {file,read}=fixture(t)
  const install=file('linked skill')
  try{
    fs.symlinkSync(path.resolve(base,'../..'),install,process.platform==='win32'?'junction':'dir')
  }catch(error){
    if(process.platform==='win32'&&['EPERM','EACCES'].includes(error.code)){
      return t.skip('Windows denied directory junction creation ('+error.code+')')
    }
    throw error
  }
  const executable=path.join(install,'scripts','cli.mjs')
  const cwd=fs.mkdtempSync(path.join(base,'.run-'))
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}))
  const launch=cmd=>{
    const r=spawnSync(process.execPath,[executable,cmd],{cwd,encoding:'utf8'})
    assert.equal(r.status,0,r.stderr)
    return JSON.parse(r.stdout)
  }
  try{
    assert.equal(launch('init').created.length,5)
    assert.equal(launch('resume').action,'plan')
    assert.ok(read('linked skill/SKILL.md').startsWith('---'))
  }finally{
    fs.unlinkSync(install)
  }
})
