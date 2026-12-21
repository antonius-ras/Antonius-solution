const patterns={
  js:/\b(?:function|class|interface|type|enum|const|let|var)\s+([$\w]+)/g,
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
  if(key==='js'){
    info.imports=distinct(s,/(?:\bfrom\s*|\b(?:require|import)\s*\(?\s*)['"]([.\w@/-]+)['"]/g)
    info.exports=distinct(s,/\bexport\s+(?:default\s+)?(?:async\s+)?(?:const|function|class|type|interface|enum)\s+([\w$]+)/g)
    info.routes=[...s.matchAll(/\b(?:app|server|router|fastify)\.(get|post|put|patch|delete)\(\s*['"](\/[\w/:-]*)['"]/gi)].map(x=>x[1].toUpperCase()+' '+x[2])
  }
  if(file.split('/').pop()==='package.json'){
    const pkg=JSON.parse(s)
    info.kind='package'
    for(const k of ['dependencies','devDependencies','scripts']){
      for(const [name,v] of Object.entries(pkg[k]??{})){
        if(!/^[@\w:/.-]+$/.test(name))continue
        const version=k!=='scripts' && /^[~^<>=\d .x*-]+$/.test(v)?' '+v:''
        info.names.push(k+' '+name+version)
      }
    }
  }
  return info
}
