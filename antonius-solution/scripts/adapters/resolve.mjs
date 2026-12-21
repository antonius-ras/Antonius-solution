import path from 'node:path'
const {dirname,join}=path.posix

// ตัด comment และ trailing comma ใน JSONC โดยรักษา string literal
export function parsePaths(file,s){
  const plain=s.replace(/"(?:\\.|[^"\\])*"|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|,(?=\s*[\]}])/g,
    token=>token.startsWith('"')?token:' ')
  const {baseUrl='.',paths={}}=JSON.parse(plain).compilerOptions??{}
  const dir=dirname(file)
  return {dir:dir==='.'?'':dir+'/',base:join(dir,baseUrl),paths}
}

export function link(entries,configs){
  const byFile=new Map(entries.map(e=>[e.file,e]))
  const refs=new Map(entries.map(e=>[e.file,new Set()]))
  const missing=[]
  configs.sort((a,b)=>b.dir.length-a.dir.length)
  function resolve(stem){
    const bare=stem.replace(/\.[cm]?jsx?$/,'')
    const candidates=[stem,bare]
    for(const x of ['ts','tsx','js','jsx','mts','cts','mjs','cjs','json','css','vue','svelte']){
      candidates.push(bare+'.'+x,join(bare,'index.'+x))
    }
    return candidates.find(p=>byFile.has(p))
  }
  for(const e of entries){
    const cfg=configs.find(c=>e.file.startsWith(c.dir))
    for(const spec of e.imports){
      const options=[]
      if(spec.startsWith('.'))options.push(join(dirname(e.file),spec))
      else{
        if(cfg)for(const [alias,targets] of Object.entries(cfg.paths)){
          const [prefix,suffix]=alias.split('*')
          if(suffix===undefined?spec!==alias:!spec.startsWith(prefix)||!spec.endsWith(suffix))continue
          const name=spec.slice(prefix.length,spec.length-(suffix?.length??0))
          for(const target of targets)options.push(join(cfg.base,target.replace('*',name)))
        }
        if(spec.startsWith('@/')&&!options.length)options.push(join(cfg?.dir??'','src',spec.slice(2)))
        if(cfg&&!options.length&&resolve(join(cfg.base,spec)))options.push(join(cfg.base,spec))
      }
      const found=options.map(resolve).find(Boolean)
      if(found)refs.get(found).add(e.file)
      else if(options.length)missing.push({file:e.file,import:spec})
    }
  }
  return {refs,missing}
}
