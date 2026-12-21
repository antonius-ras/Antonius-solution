import {event} from './project.mjs'
import fs from 'node:fs'
import {check,clean,read,safe,put,hash,localStorage} from '../core/files.mjs'
function validate(f){
  check(typeof f==='string' && !/(^|\/)\.|(?:password|secrets?|credentials?|private[-_]?key|\.env|token|\.pem|\.pfx)/i.test(f) &&
    /\.(?:[cm]?[jt]sx?|py|css|scss|html|go|cs|lua|luau|vue|svelte|md|sql)$/i.test(f),'Use ordinary project source paths only')
  check(f!=='docs/Main_Progress.md','Progress is append-only')
  safe(f)
}
function source(f){
  validate(f)
  const text=read(f)
  if(text!==null){check(text.length<500000,'Large file refused');clean(text)}
  return text
}
const digest=s=>s===null?null:hash(s)
function delta(file,old){
  const now=source(file),a=old??'',b=now??''
  let left=0,right=0
  while(left<Math.min(a.length,b.length)&&a[left]===b[left])left++
  while(right<Math.min(a.length,b.length)-left && a[a.length-right-1]===b[b.length-right-1])right++
  return {file,before:digest(old),after:digest(now),left,right,original:a.slice(left,a.length-right)}
}
export function patch(mode,id,paths){
  check(/^UPD-\d+$/.test(id),'Use UPD-0001 format')
  const dir='.project/history/',pending=dir+id+'.pending',saved=dir+id+'.patch'
  if(mode==='begin'){
    check(paths.length && new Set(paths).size===paths.length,'List unique source paths')
    check(read(saved)===null && read(pending)===null,'Update ID already exists')
    const input=paths.map(file=>({file,old:source(file)}))
    check(localStorage()('history/'),'Ignore local history first')
    put(pending,JSON.stringify(input))
    return {captured:paths}
  }
  if(mode==='discard'){
    check(paths[0]==='--confirm' && read(pending)!==null,'Confirm discard of pending capture')
    fs.unlinkSync(safe(pending));return {discarded:id}
  }
  if(mode==='save'){
    const input=read(pending)
    check(input!==null,'No pending capture')
    const changes=JSON.parse(input).map(({file,old})=>delta(file,old)).filter(d=>d.before!==d.after)
    check(changes.length,'No change to save')
    const log=event('Patch saved '+id,changes.map(d=>d.file))
    put(saved,clean(JSON.stringify(changes)))
    fs.unlinkSync(safe(pending))
    log.commit?.()
    return {saved:id,logged:log.logged,changed:changes.map(d=>d.file)}
  }
  check(mode==='preview'||mode==='restore','Invalid patch operation')
  const record=read(saved)
  check(record!==null,'No local patch')
  const items=JSON.parse(record).map(({file,before,after,left,right,original})=>{
    const now=source(file)
    check(digest(now)===after,'Later changes detected in '+file)
    const text=now??''
    const old=before===null?null:text.slice(0,left)+original+text.slice(text.length-right)
    check(digest(old)===before,'Inconsistent patch')
    return {file,old,now}
  })
  if(mode==='restore'){
    check(paths[0]==='--confirm','Preview, review and explicitly confirm first')
    const log=event('Rollback '+id,items.map(x=>x.file))
    for(const {file,old,now} of items){
      if(old===null){
        check(now!==null && read(file)===now,'Refusing deletion')
        fs.unlinkSync(safe(file))
      }else put(file,old,now)
    }
    log.commit?.()
  }
  return {mode,id,changes:items.map(x=>({file:x.file,action:x.old===null?'remove':x.now===null?'recreate':'edit'}))}
}
