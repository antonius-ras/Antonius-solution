import {read,asset,check,put,localStorage} from './files.mjs'

const load=f=>JSON.parse(asset(f))
const schema=load('config/schema.json')
const version=load('manifest.json').version
const prefPath='.project/preferences.local.json'

function merge(target,data,shape=schema,prefix=''){
  check(data&&typeof data==='object'&&!Array.isArray(data),'Invalid configuration at '+prefix)
  for(const [k,v] of Object.entries(data)){
    const key=prefix+k
    check(Object.hasOwn(shape.properties,k),'Unknown setting '+key)
    const spec=shape.properties[k]
    if(spec.type==='object'){
      target[k]=merge(target[k]??{},v,spec,key+'.')
      continue
    }
    const valid=spec.type==='integer'
      ?Number.isInteger(v)&&v>=spec.minimum&&v<=spec.maximum
      :typeof v===spec.type
    check(valid&&(!spec.enum||spec.enum.includes(v))&&(!Object.hasOwn(spec,'const')||v===spec.const),'Invalid setting '+key)
    target[k]=v
  }
  return target
}

function expand(data){
  const map={}
  for(const [key,value] of Object.entries(data)){
    const parts=key.split('.')
    check(parts.every(p=>/^[A-Za-z][A-Za-z0-9]*$/.test(p)&&!Object.hasOwn(Object.prototype,p)),'Invalid preference name')
    const last=parts.pop()
    let scope=map
    for(const k of parts)scope=scope[k]??={}
    scope[last]=value
  }
  return map
}

function local(){
  const before=read(prefPath)
  const state=JSON.parse(before??'{"values":{},"history":[]}')
  check(state?.values&&typeof state.values==='object'&&Array.isArray(state.history),'Invalid preference data')
  merge({},expand(state.values))
  return {state,before}
}

export function settings(values,agents=read('AGENTS.md')){
  const project=JSON.parse(read('.project/config.json')??'{}')
  check(project&&typeof project==='object'&&!Array.isArray(project),'Invalid project config')
  const name=project.profile??'personal'
  check(['personal','enterprise','fullstack','ai-development','game-development'].includes(name),'Unknown profile')
  const layers=[load('config/defaults.json'),load('config/preferences.json'),load('config/profiles/'+name+'.json'),
    project.overrides??{},expand(values??local().state.values)]
  const result=layers.reduce((out,layer)=>merge(out,layer),{})
  const header=agents?.match(/^# Project instructions · Antonius-solution ([\d.]+)/m)?.[1]
  const reviewVersion=[header,project.skillVersion].some(x=>x!=null&&x!==version)
  return {version,profile:name,settings:result,reviewVersion}
}

export function preference([action='list',key,value,flag]){
  const {state,before}=local()
  if(action==='list')return state.values
  if(action==='history')return state.history
  check(['set','remove'].includes(action)&&key,'Use preferences set KEY VALUE --confirm or remove KEY --confirm')
  check((action==='set'?flag:value)==='--confirm','Only persist after explicit approval')
  const previous=state.values[key]
  if(action==='set'){
    check(settings().settings.learning!=='off','Learning is off')
    check(typeof value==='string','Missing value')
    const parsed=/^(?:true|false|\d+)$/.test(value)?JSON.parse(value):value
    const updated={...state.values,[key]:parsed}
    settings(updated)
    if(previous===parsed)return state.values
    state.values=updated
  }else{
    check(Object.hasOwn(state.values,key),'No such project preference')
    delete state.values[key]
    settings(state.values)
  }
  state.history.push({at:new Date().toISOString(),action,key,previous,value:state.values[key]})
  check(localStorage()('preferences.local.json'),'Ignore preferences.local.json first')
  put(prefPath,JSON.stringify(state,null,2)+'\n',before)
  return state.values
}
