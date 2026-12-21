import fs from 'node:fs'
import {inspect} from '../adapters/source.mjs'
import {link,parsePaths} from '../adapters/resolve.mjs'
import {safe,root,docs,read,block,put,clean,localStorage} from '../core/files.mjs'
import {settings} from '../core/config.mjs'
import {compatible,version} from './project.mjs'
import {dependencies} from './dependencies.mjs'

const cacheFile='.project/registry.local.json'
const ignored=/^(?:dist|node_modules|build|out|target|coverage|vendor|__pycache__|venv|generated|bin|obj|secrets?)$/i
const source=/\.(?:[cm]?[jt]sx?|py|go|cs|luau?|scss|css|sql|http|vue|svelte)$/i
function* scan(dir=''){
  for(const e of fs.readdirSync(dir?safe(dir):root,{withFileTypes:true})){
    if(e.isSymbolicLink()||e.name.startsWith('.')||ignored.test(e.name))continue
    const f=dir?dir+'/'+e.name:e.name
    if(e.isDirectory()){yield* scan(f);continue}
    if(!e.isFile()||/\.min\.|\.d\.ts$/.test(e.name))continue
    if(!source.test(e.name)&&!['package.json','tsconfig.json','jsconfig.json'].includes(e.name))continue
    const st=fs.statSync(safe(f),{bigint:true})
    yield {f,stamp:[st.size,st.ctimeNs,st.mtimeNs,st.ino].join('-'),large:st.size>1024*1024}
  }
}

function index(mode){
  const useCache=mode==='update'&&settings().settings.registry.strategy==='incremental'
  const old=mode==='update'||mode==='rebuild'?read(cacheFile):null
  let prior={}
  if(useCache&&old){
    try{
      const cache=JSON.parse(old)
      if(cache.version===version)prior=cache.entries??{}
    }catch{/* ถ้า cache เสีย สร้างทะเบียนใหม่จากต้นฉบับ */}
  }
  const entries=[],configs=[],warnings=[],next=Object.create(null)
  let reused=0
  for(const {f,stamp,large} of scan()){
    if(large){warnings.push('Review large file '+f);continue}
    if(/(?:^|\/)[tj]sconfig\.json$/.test(f)){
      try{configs.push(parsePaths(f,read(f)))}catch{warnings.push('Review aliases in '+f)}
      continue
    }
    if(mode==='dependencies'&& !/(^|\/)package\.json$/.test(f))continue
    const hit=prior[f]?.stamp===stamp&&prior[f].info?.file===f
    const info=hit?prior[f].info:inspect(f,read(f))
    if(hit)reused++
    entries.push(info)
    next[f]={stamp,info}
  }
  entries.sort((a,b)=>a.file.localeCompare(b.file,'en'))
  return {entries,configs,warnings,reused,old,next}
}

const cell=s=>s.replace(/[|<>\x00-\x1f]/g,' ').replaceAll('[','(').replaceAll(']',')')
export function registry(mode){
  const {entries,configs,warnings,reused,old,next}=index(mode)
  const deps=dependencies(entries)
  if(mode==='dependencies')return {...deps,warnings}
  const {refs,missing}=link(entries,configs)
  const edits=[]
  for(const group of [2,3,4]){
    const table=['| ไฟล์ | ประเภท | Symbol / API | Props / Variants | Import | ผู้เรียกที่พบ |','|---|---|---|---|---|---|']
    for(const e of entries.filter(x=>x.group===group)){
      const packages=e.kind==='package'?deps.packages.filter(p=>p.file===e.file)
        .map(p=>p.scope+' '+p.name+' '+(p.version??p.range)):[]
      const items=[...new Set([...e.routes,...e.exports,...e.names,...packages])]
      const cells=[e.file,e.kind,items.join(', '),(e.props??[]).join(', '),e.imports.join(', '),[...refs.get(e.file)].join(', ')]
      table.push('| '+cells.map(cell).join(' | ')+' |')
    }
    const f=docs[group],before=read(f)
    const after=block(compatible(f,before),'registry',clean(table.join('\n')))
    if(before!==after)edits.push({f,before,after})
  }
  if(mode==='check'&&edits.length)process.exitCode=1
  if(mode!=='check'){
    const serialized=JSON.stringify({version,entries:next})
    if(Buffer.byteLength(serialized)<=8*1024*1024&&localStorage()('registry.local.json')){
      put(cacheFile,clean(serialized),old)
    }else warnings.push('No local cache written')
    for(const {f,before,after} of edits)put(f,after,before)
  }
  return {scanned:entries.length,reused,parsed:entries.length-reused,
    [mode==='check'?'stale':'updated']:edits.map(x=>x.f),warnings,unresolved:missing,
    dependencyIssues:deps.issues,coverage:'Static index. Verify computed routes, indirect types and dynamic links.'}
}
