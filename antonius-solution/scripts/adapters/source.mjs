import {analyze} from './javascript.mjs'
const patterns={
  py:/^\s*(?:def|class)\s+(\w+)/gm,
  go:/\b(?:type|func)\s+(?:\([^)]*\)\s+)?(\w+)/g,
  cs:/\b(?:class|enum|interface|record|struct)\s+(\w+)/g,
  lua:/\bfunction\s+([\w.:]+)/g,
  css:/^\s*(--[\w-]+)\s*:/gm,
  sql:/\bcreate\s+(?:or\s+replace\s+)?(?:table|view|function|procedure)\s+([\w.]+)/gi
}
const distinct=(s,r)=>[...new Set([...s.matchAll(r)].map(x=>x[1]))]
export function inspect(file,s){
  const ext=file.split('.').pop().toLowerCase()
  const key=/^[cm]?[jt]sx?$/.test(ext)?'js':ext==='luau'?'lua':ext==='scss'?'css':ext
  const test=/(^|\/)(__tests__|tests?|specs?|e2e)\/|[._](spec|test)\.|\/?test_[^/]+\.py$|\.http$/i.test(file)
  const ui=/\/(components|layouts|styles|tokens|pages)\/|\.([jt]sx|css|scss|vue|svelte)$/i.test('/'+file)
  const info={file,group:test?4:ui?2:3,kind:test?'test':key,names:[],imports:[],exports:[],routes:[]}
  if(patterns[key]) info.names=distinct(s,patterns[key]).filter(x=>!/secret|password|token|apiKey/i.test(x))
  if(key==='js')Object.assign(info,analyze(s))
  if(file.split('/').pop()==='package.json'){
    const pkg=JSON.parse(s)
    info.kind='package'
    for(const name of Object.keys(pkg.scripts??{})){
      if(/^[@\w:/.-]+$/.test(name))info.names.push('scripts '+name)
    }
  }
  return info
}
