import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {randomUUID,createHash} from 'node:crypto'

export const home = fs.realpathSync(fileURLToPath(new URL('../../',import.meta.url)))
export const root = fs.realpathSync(process.cwd())
export const hash = s => createHash('sha256').update(s).digest('hex')
export function check(ok,msg){ if(!ok) throw Error(msg) }
export const asset = f => fs.readFileSync(path.join(home,f),'utf8')
export const docs = ['AGENTS.md',...['Plan','Design','Architecture','Progress'].map(x=>'docs/Main_'+x+'.md')]
export const progress = docs[4]
export function safe(rel){
  check(typeof rel==='string' && rel.length && !/[:\\\x00-\x1f]/.test(rel),'Invalid relative path')
  let p=root
  for(const part of rel.split('/')){
    check(part && !/^(?:\.{1,2}|\.git)$/i.test(part) && !/[. ]$/.test(part),'Unsafe path')
    p=path.join(p,part)
    const st=fs.lstatSync(p,{throwIfNoEntry:false})
    check(!st || (!st.isSymbolicLink() && (st.isDirectory() || (st.isFile() && st.nlink===1))),'Link or special file refused')
  }
  return p
}
export function read(f){
  const p=safe(f)
  if(!fs.existsSync(p))return null
  check(fs.statSync(p).size<=8*1024*1024,'Oversized input '+f)
  const bytes=fs.readFileSync(p), s=bytes.toString('utf8')
  check(!s.includes('\0')&&bytes.equals(Buffer.from(s)),'Only UTF-8 text is supported')
  return s
}
export function put(f,s,old=null){
  check(root!==home && root!==path.parse(root).root,'Run from the target project')
  const p=safe(f)
  check(Buffer.byteLength(s)<=8*1024*1024,'Output exceeds readable limit '+f)
  check(read(f)===old,'Concurrent change or existing file '+f)
  if(s===old)return
  fs.mkdirSync(path.dirname(p),{recursive:true})
  if(old===null){fs.writeFileSync(p,s,{flag:'wx',mode:0o600});return}
  const tmp=p+'.'+randomUUID()+'.tmp'
  try {
    fs.writeFileSync(tmp,s,{flag:'wx',mode:fs.statSync(p).mode & 0o777})
    check(Buffer.byteLength(s)<=8*1024*1024,'Output exceeds readable limit '+f)
  check(read(f)===old,'File changed during edit')
    fs.renameSync(tmp,p)
  } finally {if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
}
export function clean(s){
  check(!/(?:-----BEGIN [^-]*PRIVATE KEY|(?:password|secret|api[_-]?key|access[_-]?token|authorization)\s*['"]?\s*[:=]\s*['"]?[^\s]{4}|bearer\s+[\w.-]+|gh[pousr]_\w{15}|github_pat_|sk-[A-Za-z0-9_-]{10}|:\/\/[^/\s]+:[^/\s]+@)/i.test(s),'Possible sensitive content refused')
  return s
}
export function block(s,key,body,append=false){
  const a='<!-- aw:'+key+' -->', b='<!-- /aw:'+key+' -->'
  check(s && s.split(a).length===2 && s.split(b).length===2 && s.indexOf(a)<s.indexOf(b),'Missing or duplicate markers '+key)
  const i=s.indexOf(a)+a.length,j=s.indexOf(b),nl=s.includes('\r\n')?'\r\n':'\n'
  const value=(append?s.slice(i,j).trimEnd()+nl:nl)+body.trim().replace(/\r?\n/g,nl)+nl
  return s.slice(0,i)+value+s.slice(j)
}

// สร้างกฎละเว้นเฉพาะข้อมูลในเครื่องเมื่อยังไม่มีไฟล์เดิม
export function localStorage(){
  const f='.project/.gitignore'
  const old=read(f)
  if(old===null)put(f,'history/\nregistry.local.json\npreferences.local.json\n')
  const rules=read(f).split(/\r?\n/)
  return file=>!rules.some(x=>x.startsWith('!'))&&rules.some(x=>x==='*'||x===file)
}
