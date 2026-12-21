import fs from 'node:fs'
import {inspect} from '../adapters/source.mjs'
import {link,parsePaths} from '../adapters/resolve.mjs'
import {check,bounds,safe,root,docs,read,block,put,clean,localStorage} from '../core/files.mjs'
import {settings} from '../core/config.mjs'
import {compatible,version,progressUpdate} from './project.mjs'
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

// A broken local cache should only cost another parse.
function reusable(entry,f,stamp){
  const info=entry?.info
  return entry?.stamp===stamp && info?.file===f &&
    [2,3,4].includes(info.group) && typeof info.kind==='string' &&
    [info.imports,info.exports,info.names,info.routes,info.props??[]]
      .every(items=>Array.isArray(items)&&items.every(v=>typeof v==='string'))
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
    const hit=reusable(prior[f],f,stamp)
    const info=hit?prior[f].info:inspect(f,read(f))
    if(hit)reused++
    entries.push(info)
    next[f]={stamp,info}
  }
  entries.sort((a,b)=>a.file.localeCompare(b.file,'en'))
  return {entries,configs,warnings,reused,old,next}
}

const cell=s=>s.replace(/[|<>\x00-\x1f]/g,' ').replaceAll('[','(').replaceAll(']',')')
export function registry(mode,finishArgs){
  let receipt,updatedProgress
  const {entries,configs,warnings,reused,old,next}=index(mode)
  const deps=dependencies(entries)
  if(mode==='dependencies')return {...deps,warnings}
  const {refs,missing}=link(entries,configs)
  const packageNames=new Map()
  for(const p of deps.packages){
    if(!packageNames.has(p.file))packageNames.set(p.file,[])
    packageNames.get(p.file).push(p.scope+' '+p.name+' '+(p.version??p.range))
  }
  const edits=[]
  for(const group of [2,3,4]){
    const table=['| ไฟล์ | ประเภท | Symbol / API | Props / Variants | Import | ผู้เรียกที่พบ |','|---|---|---|---|---|---|']
    for(const e of entries.filter(x=>x.group===group)){
      const packages=packageNames.get(e.file)??[]
      const items=[...new Set([...e.routes,...e.exports,...e.names,...packages])]
      const cells=[e.file,e.kind,items.join(', '),(e.props??[]).join(', '),e.imports.join(', '),[...refs.get(e.file)].join(', ')]
      table.push('| '+cells.map(cell).join(' | ')+' |')
    }
    const f=docs[group],before=read(f)
    const after=block(compatible(f,before),'registry',clean(table.join('\n')))
    check(Buffer.byteLength(after)<=8*1024*1024,'Registry exceeds readable limit '+f)
    if(before!==after)edits.push({f,before,after})
    if(group===4&&finishArgs){
      const update=progressUpdate(after,finishArgs)
      receipt=update.receipt
      updatedProgress={f,before,after:update.text}
    }
  }
  if(mode==='check'&&edits.length)process.exitCode=1
  if(mode!=='check'){
    const serialized=JSON.stringify({version,entries:next})
    if(serialized!==old && Buffer.byteLength(serialized)<=8*1024*1024&&localStorage()('registry.local.json')){
      put(cacheFile,clean(serialized),old)
    }else if(serialized!==old)warnings.push('No local cache written')
    for(const {f,before,after} of edits){
      if(f!==updatedProgress?.f)put(f,after,before)
    }
    if(updatedProgress)put(updatedProgress.f,updatedProgress.after,updatedProgress.before)
  }
  const report={scanned:entries.length,reused,parsed:entries.length-reused,
    [mode==='check'?'stale':'updated']:edits.map(x=>x.f),warnings,unresolved:missing,
    dependencyIssues:deps.issues,coverage:'Static index. Verify computed routes, indirect types and dynamic links.'}
  return receipt?{...receipt,index:report}:report
}

// Search the last generated tables. This intentionally never indexes source or reads the cache.
export function findInRegistry(query){
  const needle=clean(query.trim()).toLowerCase()
  check(needle.length>0&&needle.length<=100&&!/[\r\n]/.test(needle),'Supply one literal search term')
  const matches=[],missing=[]
  let total=0
  for(const doc of docs.slice(2)){
    const text=read(doc)
    if(!text||!text.includes('<!-- aw:registry -->')){
      missing.push(doc)
      continue
    }
    const [start,end]=bounds(text,'registry')
    for(const row of text.slice(start,end).trim().split(/\r?\n/).slice(2)){
      if(!row.toLowerCase().includes(needle))continue
      total++
      if(matches.length<8)matches.push({doc,row:clean(row).slice(0,300),truncated:row.length>300})
    }
  }
  return {total,matches,missing,coverage:'Saved registry only. Verify exports and callers in source.'}
}
