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
