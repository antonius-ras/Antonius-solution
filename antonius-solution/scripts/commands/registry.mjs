import fs from 'node:fs'
import path from 'node:path'
import {inspect} from '../adapters/source.mjs'
import {safe,root,docs,read,block,put,clean} from '../core/files.mjs'

function* scan(dir=''){
  const list=fs.readdirSync(dir?safe(dir):root,{withFileTypes:true})
  for(const entry of list){
    const name=entry.name
    if(entry.isSymbolicLink() || name.startsWith('.') || /^(?:dist|node_modules|build|out|target|coverage|vendor|__pycache__|venv|generated|bin|obj|secrets?)$/i.test(name))continue
    const f=dir?dir+'/'+name:name
    if(entry.isDirectory()){yield* scan(f);continue}
    if(!entry.isFile()||!/(\.(?:[cm]?[jt]sx?|py|go|cs|luau?|scss|css|sql|http|vue|svelte)$|^package\.json$)/i.test(name)||/\.min\.|\.d\.ts$/.test(name))continue
    const st=fs.statSync(safe(f))
    if(st.size>1024*1024 || st.nlink>1){yield {file:f,kind:'manual review',group:3,imports:[],exports:[],routes:[],names:[]};continue}
    yield inspect(f,read(f))
  }
}
const cell=s=>s.replace(/[|<>\x00-\x1f]/g,' ').replaceAll('[','(').replaceAll(']',')')
export function registry(mode){
  const entries=[...scan()].sort((a,b)=>a.file.localeCompare(b.file,'en'))
  const refs=new Map(entries.map(e=>[e.file,[]]))
  for(const e of entries){
    for(const spec of e.imports.filter(x=>x.startsWith('.'))){
      const stem=path.posix.join(path.posix.dirname(e.file),spec)
      const target=[stem,...['ts','tsx','js','jsx','mjs','cjs'].flatMap(x=>[stem+'.'+x,stem+'/index.'+x,stem.replace(/\.js$/,'.'+x)])].find(x=>refs.has(x))
      if(target)refs.get(target).push(e.file)
    }
  }
  const edits=[]
  for(const g of [2,3,4]){
    const table=['| ไฟล์ | ประเภท | Symbol / API | Import | ผู้เรียกที่พบ |','|---|---|---|---|---|']
    for(const e of entries.filter(x=>x.group===g)){
      const items=[...new Set([...e.routes,...e.exports,...e.names])]
      table.push('| '+[e.file,e.kind,items.join(', '),e.imports.join(', '),refs.get(e.file).join(', ')].map(cell).join(' | ')+' |')
    }
    const f=docs[g],before=read(f),after=block(before,'registry',clean(table.join('\n')))
    if(before!==after)edits.push({f,before,after})
  }
  if(mode==='check'&&edits.length)process.exitCode=1
  if(mode!=='check')for(const {f,before,after} of edits)put(f,after,before)
  return {scanned:entries.length,[mode==='check'?'stale':'updated']:edits.map(x=>x.f),coverage:'Pattern index; verify dynamic calls and aliases manually'}
}
