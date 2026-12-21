import fs from 'node:fs'
import {asset,clean,docs,progress,read,safe} from '../core/files.mjs'
import {settings} from '../core/config.mjs'
import {compatible,latest,classify} from './project.mjs'
import {decisionSummary} from './decisions.mjs'

// Only differences from the shipped defaults need to enter the model's context.
function differences(actual,defaults){
  const out={}
  for(const [key,value] of Object.entries(actual)){
    if(typeof value==='object'){
      const nested=differences(value,defaults?.[key])
      if(Object.keys(nested).length)out[key]=nested
    }else if(value!==defaults?.[key])out[key]=value
  }
  return out
}

const actions={
  'Planning':'plan','Planned':'review-plan','In Progress':'verify-scope','Testing':'verify-scope',
  'Ready for Review':'wait-review','Revision Required':'review-feedback','Blocked':'report-blocker',
  'Completed':'stop','Cancelled':'stop','Rollback':'verify-rollback','Unknown':'inspect'
}

export function resume(){
  const agents=read(docs[0])
  const {profile,settings:config,version,reviewVersion}=settings(undefined,agents)
  const result={version,profile,action:'inspect'}
  const overrides=differences(config,JSON.parse(asset('config/defaults.json')))
  if(Object.keys(overrides).length)result.overrides=overrides
  const missing=docs.filter(f=>!fs.statSync(safe(f),{throwIfNoEntry:false})?.isFile())
  if(missing.length)result.missing=missing
  if(reviewVersion)result.reviewVersion=true
  if(missing.length){
    result.action='inspect-docs'
    return result
  }

  const text=read(progress)
  if(compatible(progress,text)!==text)return {...result,action:'preview-migration',needsMigration:[progress]}
  const current=clean(latest(text))
  const state=classify(current)
  result.state=state
  result.current=Array.from(current.slice(0,1024)).slice(0,480).join('')
  if(current!==result.current)result.truncated=true
  const summary=decisionSummary(read(docs[1]),text)
  Object.assign(result,summary)
  result.action=actions[state]
  if(result.truncated||summary.inspectPlan)result.action='inspect'
  if(summary.pending&&!summary.inspectPlan&&!result.truncated){
    if(state==='Planning')result.action='ask'
    else if(['Testing','In Progress'].includes(state))result.action='inspect'
  }
  if(reviewVersion)result.action='preview-migration'
  return result
}
