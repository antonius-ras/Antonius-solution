import {init,status,record} from './commands/project.mjs'
import {registry} from './commands/registry.mjs'
import {patch} from './commands/patch.mjs'
import {settings} from './core/config.mjs'
import {check} from './core/files.mjs'

const help = [
  'Run from the target root with Node 20+ and an absolute path to scripts/cli.mjs',
  'init | status | check | config | history',
  'checkpoint "T001 In Progress · files · next step"',
  'progress UPD-0001 T001 "request · files · test evidence · result · next"',
  'registry check|update|rebuild  (full scan, changed blocks only)',
  'patch begin UPD-0001 src/example.ts ...',
  'patch save|preview UPD-0001',
  'patch restore|discard UPD-0001 --confirm'
].join('\n')
function run([cmd='help',...rest]){
  switch(cmd){
    case 'init':return init()
    case 'check':
    case 'status':{
      const report=status()
      if(cmd==='check' && report.missing.length)process.exitCode=1
      return report
    }
    case 'config':return settings()
    case 'checkpoint': case 'history': case 'progress':return record(cmd,rest)
    case 'registry':
      check(['check','update','rebuild'].includes(rest[0]),help)
      return registry(rest[0])
    case 'patch':return patch(rest[0],rest[1],rest.slice(2))
    case 'help':case '--help':return help
    default:throw Error(help)
  }
}
try{
  const output=run(process.argv.slice(2))
  console.log(typeof output==='string'?output:JSON.stringify(output,null,2))
}catch(error){
  console.error(error instanceof SyntaxError?'Invalid JSON. Check configuration and records.':error.message)
  process.exitCode=2
}
