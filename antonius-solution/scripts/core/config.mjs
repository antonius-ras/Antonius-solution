import {read,asset,check} from './files.mjs'
const load = f=>JSON.parse(asset(f))
export function settings(){
  const project=JSON.parse(read('.project/config.json')??'{}')
  const name=project.profile??'personal'
  check(['personal','enterprise','fullstack','ai-development','game-development'].includes(name),'Unknown profile')
  const schema=load('config/schema.json').properties
  const result={}
  for(const layer of [load('config/defaults.json'),load('config/preferences.json'),load('config/profiles/'+name+'.json'),project.overrides??{}]){
    for(const [key,value] of Object.entries(layer)){
      const rule=schema[key]
      check(Object.hasOwn(schema,key) && (rule.enum?rule.enum.includes(value):rule.type==='integer'?Number.isInteger(value)&&value>=rule.minimum&&value<=rule.maximum:typeof value===rule.type),'Invalid setting '+key)
      result[key]=value
    }
  }
  return {version:'1.0.0',profile:name,settings:result,reviewVersion:project.skillVersion && project.skillVersion!=='1.0.0'}
}
