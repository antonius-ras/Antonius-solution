import {asset,check,read,put} from '../core/files.mjs'

const paths = {
  codex:'AGENTS.md', opencode:'AGENTS.md',
  'claude-code':'CLAUDE.md', cursor:'.cursor/rules/antonius-solution.mdc',
  generic:'instructions.md'
}

export function platform([name,flag]){
  check(Object.hasOwn(paths,name),'Choose '+Object.keys(paths).join(', '))
  const file=paths[name],before=read(file)
  const content=asset('platforms/'+name+'/'+file)
  const configured=before?.toLowerCase().includes('antonius-solution')
  if(configured)return {file,action:'already referenced, verify instructions manually'}
  check(before===null||name!=='cursor','Existing Cursor rules need manual review')
  const nl=before?.includes('\r\n')?'\r\n':'\n'
  const out=(before?before+nl+nl:'')+content.replace(/\r?\n/g,nl)
  if(flag==='--confirm')put(file,out,before)
  return {file,mode:flag==='--confirm'?'written':'preview',action:before?'append':'create',instructions:content}
}
