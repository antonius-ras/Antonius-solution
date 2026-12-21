import fs from 'node:fs'
import {safe,check,clean,docs,hash,progress,put,read,block} from '../core/files.mjs'
import {settings} from '../core/config.mjs'
import {compatible,eventText,latest,classify} from './project.mjs'

const plan=docs[1]
const validId=/^D-\d{2,6}$/
const letters='ABC'
const revision=row=>hash(row).slice(0,16)
const inspectPlan={inspectPlan:true}

function field(s,limit=140){
  check(typeof s==='string' && s.trim() && s.length<=limit && !/[|<>\x00-\x1f\\]/.test(s),
    'Use short single-line decision text without pipes, angle brackets or backslashes')
  return clean(s.trim())
}

// Work only with the six-column DECISIONS table. Preserve headings, free notes and line endings.
function table(source){
  const headings=[...source.matchAll(/^## DECISIONS[ \t]*\r?$/gm)]
  if(headings.length!==1)return null
  const start=headings[0].index
  const body=source.slice(start).split(/\r?\n(?=##? )/,1)[0]
  const lines=body.split(/\r?\n/)
  const first=lines.findIndex(s=>s.startsWith('|'))
  const cells=s=>s.slice(1,-1).split('|').map(x=>x.trim())
  if(first<1||cells(lines[first]).length!==6||cells(lines[first])[0]!=='ID'||
    !/^\|(?:\s*:?-{3,}:?\s*\|){6}\s*$/.test(lines[first+1]??''))return null
  const rows=new Map()
  let end=first+2
  for(;end<lines.length && lines[end].startsWith('|');end++){
    const line=lines[end]
    const parts=cells(line.trimEnd())
    const [id,question,choices,advice,status]=parts
    if(!line.trimEnd().endsWith('|')||parts.length!==6||!validId.test(id)||rows.has(id))return null
    rows.set(id,{line,index:end,id,question,choices,advice,status})
  }
  if(lines.some((line,i)=>(i<first||i>=end)&&/^\s*\||\bD-\d+/.test(line)))return null
  const nl=body.includes('\r\n')?'\r\n':'\n'
  function replace(row,line){
    if(row)lines[row.index]=line
    else lines.splice(end,0,line)
    return source.slice(0,start)+lines.join(nl)+source.slice(start+body.length)
  }
  return {rows,replace}
}

function decode(row){
  const options=row.choices.split('<br>')
  if(options.length<2||options.length>3||options.some((x,i)=>!x.startsWith(letters[i]+'. ')))return null
  const match=row.advice.match(/^Recommend ([ABC]) · (.+)$/)
  if(!match||!options[letters.indexOf(match[1])])return null
  const prompt={id:row.id,revision:revision(row.line),question:field(row.question),
    options:options.map(x=>field(x,144)),recommend:match[1],reason:field(match[2])}
  return prompt
}

// Detect interrupted saves and manual changes to recorded options, even after a restart.
function summaryOf(data,progressText){
  if(!data)return inspectPlan
  const history=progressText.match(/<!-- aw:history -->([\s\S]*?)<!-- \/aw:history -->/)?.[1]??''
  const receipts=new Map()
  for(const match of history.matchAll(/^Decision (D-\d+) · (?:Pending|Confirmed [ABC]) · ([a-f0-9]{16}) · /gm)){
    receipts.set(match[1],match[2])
  }
  for(const [id,key] of receipts){
    if(!data.rows.has(id)||revision(data.rows.get(id).line)!==key)return inspectPlan
  }
  const confirmed=[]
  let pending
  for(const row of data.rows.values()){
    if(row.status==='Pending'){
      if(pending||!receipts.has(row.id))return inspectPlan
      pending=decode(row)
      if(!pending)return inspectPlan
    }else if(/^(?:(?:Confirmed|Approved)(?:\s|$)|ยืนยัน(?:แล้ว)?|อนุมัติ(?:แล้ว)?|ตกลงแล้ว)/i.test(row.status)){
      const choice=row.status.match(/^Confirmed ([ABC]) · /)?.[1]
      const info={id:row.id,topic:clean(row.question).slice(0,72)}
      if(choice&&receipts.has(row.id)){
        const selected=decode(row)?.options[letters.indexOf(choice)]
        if(!selected)return inspectPlan
        info.choice=choice
        info.selected=selected.slice(3)
      }
      confirmed.push(info)
    }else if(!/^(Superseded|Cancelled|ยกเลิก|แทนที่)/i.test(row.status))return inspectPlan
  }
  return {...(confirmed.length?{recentDecisions:confirmed.slice(-3)}:{}),...(pending?{pending}:{})}
}
export function decisionSummary(source,progressText){
  return summaryOf(table(source),progressText)
}

function ask(data,id,args){
  const [question,recommend,reason,...options]=args
  check(!data.rows.has(id),'Decision ID already exists')
  check(options.length===2||options.length===3,'Supply two or three options')
  check(recommend?.length===1 && letters.slice(0,options.length).includes(recommend),'Recommend an offered letter')
  const choices=options.map(s=>field(s))
  check(new Set(choices).size===choices.length,'Options must be distinct')
  const items=choices.map((s,i)=>letters[i]+'. '+s).join('<br>')
  const line='| '+id+' | '+field(question)+' | '+items+' | Recommend '+recommend+' · '+field(reason)+' | Pending | — |'
  return {line,label:'Pending',after:data.replace(null,line)}
}

function answer(data,pending,id,args){
  const [letter,seen,flag]=args
  check(args.length===3&&flag==='--confirm','Confirm only the user’s explicit answer')
  check(pending?.id===id&&pending.revision===seen,'Decision changed or already answered. Run resume')
  const choice=letter.toUpperCase()
  check(/^[ABC]$/.test(choice)&&pending.options.some(x=>x.startsWith(choice+'. ')),'Choose an offered letter')
  const row=data.rows.get(id)
  const label='Confirmed '+choice
  const line=row.line.replace(' | Pending | — |', ' | '+label+' · '+new Date().toISOString().slice(0,10)+' UTC | — |')
  check(row.line!==line,'Unexpected decision format. Inspect the plan')
  return {line,label,after:data.replace(row,line)}
}

export function decide([mode,id,...args]){
  check(validId.test(id)&&['ask','answer'].includes(mode),'Use decision ask or answer with D-01')
  check(!settings().reviewVersion,'Review migration first')
  const before=read(plan),old=read(progress)
  check(docs.slice(0,4).every(f=>fs.statSync(safe(f),{throwIfNoEntry:false})?.isFile()),'Missing project documents')
  check(before&&old&&compatible(progress,old)===old,'Check project documents first')
  const data=table(before)
  const summary=summaryOf(data,old)
  check(!summary.inspectPlan,'Inspect the DECISIONS table before editing')
  const current=latest(old)
  check(classify(current)==='Planning',
    'Only use decision commands during Planning. Review CURRENT first')
  if(mode==='ask')check(!summary.pending,'Answer the pending decision first')
  const change=mode==='ask'?ask(data,id,args):answer(data,summary.pending,id,args)
  const key=revision(change.line)
  const message='Decision '+id+' · '+change.label+' · '+key
  const next=mode==='ask'?'รอคำตอบ '+id:'ตรวจข้อตัดสินใจถัดไป ยังไม่อนุมัติแผน'
  const updated=eventText(block(old,'current','Planning · '+next),message,[plan])
  const receipt=decisionSummary(change.after,updated)
  check(!receipt.inspectPlan,'Review the decision table and progress history')
  // Prepare both documents first. Never overwrite an intervening edit to either file.
  check(read(progress)===old,'Progress changed. Run resume')
  put(plan,change.after,before)
  try{put(progress,updated,old)}
  catch{
    try{put(plan,before,change.after)}
    catch{throw Error('Partial decision write. Reconcile DECISIONS with HISTORY before continuing')}
    throw Error('Progress write failed. Reverted this decision, inspect both files')
  }
  return {id,status:change.label,...receipt}
}
