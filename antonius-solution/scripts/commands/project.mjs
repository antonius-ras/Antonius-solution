import {settings} from '../core/config.mjs'
import {execFileSync} from 'node:child_process'
import {asset,block,check,clean,docs,progress,put,read,root} from '../core/files.mjs'

export const version=JSON.parse(asset('manifest.json')).version
const markers=new Map([[docs[2],['registry']],[docs[3],['registry']],[progress,['current','history','registry']]])
const labels={current:'CURRENT',history:'HISTORY',registry:'REGISTRY'}

// เติมเฉพาะคู่ที่ขาดทั้งคู่ หากเสียหายให้ผู้ใช้ตรวจข้อความเดิมก่อน
export function compatible(f,s){
  check(s!==null,'Missing '+f+' — run init')
  const nl=s.includes('\r\n')?'\r\n':'\n'
  let result=s
  for(const key of markers.get(f)??[]){
    const start='<!-- aw:'+key+' -->', end='<!-- /aw:'+key+' -->'
    if(!result.includes(start)&&!result.includes(end)){
      const title=key==='registry'&&f===progress?'TEST REGISTRY':labels[key]
      result+=[nl,'## '+title,start,end,''].join(nl)
    }
    block(result,key,'')
  }
  let open=''
  for(const [,close,key] of result.matchAll(/<!-- (\/?)aw:(current|history|registry) -->/g)){
    check(close?open===key:!open,'Overlapping markers in '+f)
    open=close?'':key
  }
  return result
}

export function init(){
  const missing=docs.filter(f=>read(f)===null)
  for(const f of missing)put(f,asset('assets/templates/'+f))
  return {created:missing,preserved:docs.filter(f=>!missing.includes(f)),needsMigration:status().needsMigration}
}

export function status(){
  const missing=[],needsMigration=[]
  for(const f of docs){
    const s=read(f)
    if(s===null)missing.push(f)
    else if(compatible(f,s)!==s)needsMigration.push(f)
  }
  const s=read(progress)??''
  return {missing,needsMigration,current:s.match(/<!-- aw:current -->([\s\S]*?)<!-- \/aw:current -->/)?.[1].trim()||'Review required'}
}

export function migrate(args){
  const apply=args.includes('--confirm')
  const parts=args.filter(x=>x!=='--confirm')
  check(parts.every(x=>['documents','version'].includes(x)),'Use documents or version')
  const changes=[]
  if(!parts.length||parts.includes('documents')){
    for(const f of markers.keys()){
      const s=read(f)
      changes.push([f,s,compatible(f,s)])
    }
  }
  if(!parts.length||parts.includes('version')){
    const f='.project/config.json'
    const s=read(f), config=JSON.parse(s??'{}')
    check(config&&typeof config==='object'&&!Array.isArray(config),'Invalid config')
    const agents=read(docs[0])
    check(agents!==null,'Run init first')
    const known=/^# Project instructions · Antonius-solution (\d+\.\d+\.\d+)\r?$/m
    for(const prior of [config.skillVersion,agents.match(known)?.[1]]){
      check(prior===undefined||['1.0.0',version].includes(prior),'Unknown migration source, review manually')
    }
    if(config.skillVersion!==version){
      config.skillVersion=version
      changes.push([f,s,JSON.stringify(config,null,2)+'\n'])
    }
    changes.push([docs[0],agents,agents.replace(known,line=>line.replace('1.0.0',version))])
  }
  const edits=changes.filter(([,a,b])=>a!==b)
  if(edits.length&&!edits.some(([f])=>f===progress)){
    const before=read(progress)
    check(before!==null,'Run init first')
    edits.push([progress,before,before])
  }
  if(apply&&edits.length){
    const change=edits.find(([f])=>f===progress)
    change[2]=eventText(change[2],'Migration '+version,edits.map(([f])=>f))
    for(const [f,s,after] of edits)put(f,after,s)
  }
  return {version,mode:apply?'applied':'preview',files:edits.map(([f])=>f)}
}

// สถานะ Git เป็นรายการที่ยังค้างทั้งโปรเจกต์ ไม่ระบุผู้เขียนจากชื่อไฟล์
export function gitChanges(){
  try{
    const prefix=execFileSync('git',['rev-parse','--show-prefix'],{cwd:root,encoding:'utf8',timeout:3000,stdio:['ignore','pipe','ignore']}).trim()
    if(prefix)return null
    const output=execFileSync('git',['--no-optional-locks','-c','core.fsmonitor=false','status','--porcelain=v1','--no-renames','-z','--untracked-files=all','--ignore-submodules=all','--','.'],
      {cwd:root,encoding:'utf8',timeout:5000,stdio:['ignore','pipe','ignore']})
    return output.split('\0').filter(Boolean).filter(line=>!/(?:^|\/)\.|secret|credential|private.key|\.pem$/i.test(line.slice(3)))
      .map(line=>line.replace(/[\r\n<>]/g,' ').trim())
  }catch{return null}
}

function latest(s){
  return s.match(/<!-- aw:current -->([\s\S]*?)<!-- \/aw:current -->/)[1].trim()
}
function nextId(s,type='UPD'){
  const ids=[...s.matchAll(/^### (UPD|EVT)-(\d+)\b/gm)].filter(m=>m[1]===type).map(m=>Number(m[2]))
  return type+'-'+String(ids.reduce((a,b)=>Math.max(a,b),0)+1).padStart(4,'0')
}
function entry(s,id,summary,automatic=false){
  check((automatic?/^EVT-\d+$/:/^UPD-\d+$/).test(id),'Expected UPD-0001')
  check(!new RegExp('^### '+id+'(?: |$)','m').test(s),'Duplicate update ID')
  const stamp=new Date().toISOString()
  const changes=settings().settings.history.includeGit?gitChanges():null
  const detail=changes?.length?'\n\nGit — ไฟล์ค้างทั้งหมดในขอบเขต (ตรวจเจ้าของก่อน Commit)\n'+changes.map(x=>'- '+x).join('\n'):''
  check(summary&&!/<!--|[\r\n]/.test(summary),'Supply one safe line')
  const text=clean('### '+id+' · '+stamp+'\n\n'+summary+detail)
  return block(s,'history',text,true)
}
function eventText(s,kind,files){
  s=compatible(progress,s)
  const id=nextId(s,'EVT')
  const note=kind+' · '+files.join(', ')
  const task=latest(s).split('\n').filter(line=>!line.startsWith('Event ')).join('\n')
  return block(entry(s,id,note,true),'current',task+'\nEvent '+id+' · '+note)
}
export function event(kind,files){
  const before=read(progress)
  if(before===null)return {logged:false}
  const after=eventText(before,kind,files)
  return {logged:true,commit:()=>put(progress,after,before)}
}
export function record(cmd,args){
  const old=read(progress)
  const s=compatible(progress,old)
  if(cmd==='history')return s.match(/<!-- aw:history -->([\s\S]*?)<!-- \/aw:history -->/)[1].trim()
  const line=clean(args.join(' ').trim())
  check(line&&!/<!--|[\r\n]/.test(line),'Supply one safe line')
  if(cmd==='checkpoint'){
    put(progress,block(s,'current',new Date().toISOString()+' · '+line),old)
    return {recorded:cmd}
  }
  const [requested,task,...rest]=args
  const id=requested==='auto'?nextId(s):requested
  check(task&&/^[\w.-]+$/.test(task)&&rest.join(' ').trim(),'Expected UPD-0001 T001 "summary"')
  const summary=task+' · '+rest.join(' ')
  const previous=latest(s).split('\n')[0]
  const same=!previous.startsWith('Latest ')&&previous.split(/\s+/).includes(task)
  const current=(same?previous+'\n':'')+'Latest '+id+' · '+summary
  put(progress,block(entry(s,id,summary),'current',current),old)
  return {recorded:cmd,id,task}
}
