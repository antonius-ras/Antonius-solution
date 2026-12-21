import {init,status,record,migrate} from './commands/project.mjs'
import {registry,findInRegistry} from './commands/registry.mjs'
import {patch} from './commands/patch.mjs'
import {platform} from './commands/platform.mjs'
import {settings,preference} from './core/config.mjs'
import {decide} from './commands/decisions.mjs'
import {resume} from './commands/resume.mjs'
import {check,projectOnly} from './core/files.mjs'

const help = [
  'Run from the target root with Node 20+ and an absolute path to scripts/cli.mjs',
  'resume  (read-only summary, verify scope before editing)',
  'decision ask D-01 "question" B "why" "option A" "option B" ["option C"]',
  'decision answer D-01 B REVISION --confirm',
  'init | status | check | config | history | dependencies',
  'migrate [documents|version] [--confirm]  (preview by default)',
  'platform codex|opencode|claude-code|cursor|generic [--confirm]',
  'preferences list|history|set KEY VALUE --confirm|remove KEY --confirm',
  'finish auto T001 "summary · tests · next step"  (registry + progress)',
  'checkpoint "T001 In Progress · files · next step"',
  'progress UPD-0001 T001 "request · files · test evidence · result · next"',
  'registry find "Button"  (saved tables only, verify actual callers)',
  'registry check|update|rebuild  (cache unchanged sources; rebuild ignores cache)',
  'patch begin UPD-0001 src/example.ts ...',
  'patch save|preview UPD-0001',
  'patch restore|discard UPD-0001 --confirm'
].join('\n')
function run([cmd='help',...rest]){
  if(!['help','--help','config','status','check','history','resume'].includes(cmd))projectOnly()
  switch(cmd){
    case 'resume':check(!rest.length,'Use resume without arguments');return resume()
    case 'decision':return decide(rest)
    case 'init':return init()
    case 'check':
    case 'status':{
      const report={...status(),reviewVersion:settings().reviewVersion}
      if(cmd==='check' && (report.missing.length || report.needsMigration.length || report.reviewVersion))process.exitCode=1
      return report
    }
    case 'config':return settings()
    case 'migrate':return migrate(rest)
    case 'preferences':return preference(rest)
    case 'platform':return platform(rest)
    case 'dependencies':return registry('dependencies')
    case 'finish':{
      check(rest.length>=3,'Expected ID TASK summary')
      return registry('update',rest)
    }
    case 'checkpoint': case 'history': case 'progress':return record(cmd,rest)
    case 'registry':
      if(rest[0]==='find'){
        check(rest.length===2,'Use registry find "Button"')
        return findInRegistry(rest[1])
      }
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
