import path from 'node:path'
import {read} from '../core/files.mjs'

// ตรวจเฉพาะ manifest และ lock ที่มีอยู่ ไม่เปิดเครือข่ายหรือติดตั้งแพ็กเกจ
export function dependencies(entries){
  const packages=[],issues=[]
  for(const entry of entries.filter(e=>e.kind==='package')){
    const dir=path.posix.dirname(entry.file)
    const lockfile=path.posix.join(dir,'package-lock.json')
    const lock=JSON.parse(read(lockfile)??'null')
    const pkg=JSON.parse(read(entry.file))
    const seen=new Set()
    for(const scope of ['dependencies','devDependencies','optionalDependencies','peerDependencies']){
      for(const [name,spec] of Object.entries(pkg[scope]??{})){
        if(!/^[@\w/.-]+$/.test(name))continue
        const item=lock?.packages?.['node_modules/'+name]??lock?.dependencies?.[name]
        const version=/^\d+\.\d+\.\d+[-+.\w]*$/.test(item?.version)?item.version:null
        const range=/^[~^<>=\d .x*|-]+$/.test(spec)?spec:'custom'
        if(seen.has(name))issues.push({file:entry.file,name,reason:'multiple scopes, review'})
        if(lock?.packages&&scope!=='peerDependencies'&&lock.packages['']?.[scope]?.[name]!==spec)
          issues.push({file:entry.file,name,reason:'manifest and lock declarations differ'})
        else if(lock&&!item)issues.push({file:entry.file,name,reason:'no matching lock entry'})
        seen.add(name)
        packages.push({file:entry.file,name,scope,range,version})
      }
    }
  }
  return {packages,issues,coverage:'Local package.json and sibling npm lock only. No network audit.'}
}
