import {asset,block,check,clean,docs,progress,put,read} from '../core/files.mjs'
export function init(){
  const missing=docs.filter(f=>read(f)===null)
  for(const f of missing)put(f,asset('assets/templates/'+f))
  return {created:missing,preserved:docs.filter(f=>!missing.includes(f))}
}
export function status(){
  const missing=docs.filter(f=>read(f)===null),s=read(progress)??''
  return {missing,current:s.match(/<!-- aw:current -->([\s\S]*?)<!-- \/aw:current -->/)?.[1].trim()??'Review required'}
}
export function record(cmd,args){
  const s=read(progress)
  check(s,'Initialize project first')
  let changed
  if(cmd==='history')return s.match(/<!-- aw:history -->([\s\S]*?)<!-- \/aw:history -->/)?.[1].trim()??'Missing history markers'
  const line=clean(args.join(' ').trim())
  check(line && !/<!--|[\r\n]/.test(line),'Supply one safe line')
  const stamp=new Date().toISOString()
  if(cmd==='checkpoint')changed=block(s,'current',stamp+' · '+line)
  else{
    check(/^UPD-\d+ \S+ .+/.test(line),'Expected UPD-0001 T001 "summary"')
    const id=args[0]
    check(!new RegExp('^### '+id+' ','m').test(s),'Duplicate update ID')
    changed=block(s,'history','### '+id+' · '+stamp+'\n\n'+args.slice(1).join(' '),true)
  }
  put(progress,changed,s)
  return {recorded:cmd}
}
