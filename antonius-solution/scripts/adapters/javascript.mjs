// อ่านเฉพาะโครงสร้างคงที่ ไม่ import โค้ดของโปรเจกต์
const lexical=/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|[$\w]+|[^\s]/g
const literal=t=>t&&/^['"`]/.test(t)&&!t.includes('$'+'{')?t.slice(1,-1):undefined
const methods=new Set(['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'])
const identifier=t=>t&&/^[$A-Z_a-z][\w$]*$/.test(t)
const safeLiteral=s=>s&&/^[\w-]{1,40}$/.test(s)

function tokens(s){
  const root=[], stack=[root]
  for(const token of s.match(lexical)??[]){
    if(token.startsWith('//')||token.startsWith('/*'))continue
    if('([{'.includes(token)){
      const group={open:token,body:[]}
      stack.at(-1).push(group)
      stack.push(group.body)
    }else if(')]}'.includes(token)){
      if(stack.length>1)stack.pop()
    }else stack.at(-1).push(token)
  }
  return root
}

function properties(body){
  const result=[]
  for(let i=0;i<body.length;i++){
    const key=literal(body[i])??body[i]
    if(!identifier(key)||/password|secret|token|apiKey/i.test(key))continue
    const optional=body[i+1]==='?'
    if(body[i+(optional?2:1)]!==':')continue
    const types=[]
    for(let j=i+(optional?3:2);j<body.length;j++){
      const v=literal(body[j])
      if(body[j]==='|')continue
      if(!safeLiteral(v))break
      types.push(v)
    }
    result.push(key+(optional?'?':'')+(types.length>1?'='+types.join('/'):''))
  }
  return result
}

function field(body,name){
  const i=body.findIndex((t,n)=>(literal(t)??t)===name&&body[n+1]===':')
  return i<0?undefined:body[i+2]
}
export function analyze(s){
  const routes=new Set(),imports=new Set(),props=new Set(),names=new Set(),exports=new Set()
  function route(verb,url){
    const method=literal(verb)?.toUpperCase(), path=literal(url)
    if(methods.has(method)&&path&&/^\/[\w.:/*?%-]*$/.test(path))routes.add(method+' '+path)
  }
  const pending=[tokens(s)]
  while(pending.length){
    const body=pending.pop()
    for(const [i,t] of body.entries()){
      if(t.body){pending.push(t.body);continue}
      const a=body[i+1],b=body[i+2],c=body[i+3]
      if(['function','class','interface','type','enum','const','let','var'].includes(t)&&identifier(a)){
        if(!/password|secret|token|apiKey/i.test(a))names.add(a)
        if(body.slice(Math.max(0,i-3),i).includes('export'))exports.add(a)
      }
      if(t==='from'||t==='import'||t==='require'){
        const spec=literal(a?.open==='('?a.body[0]:a)
        if(spec&&/^[.\w@~/-]+$/.test(spec))imports.add(spec)
      }
      if(t==='.'&&typeof a==='string'&&b?.open==='('){
        const obj=b.body[0]
        if(a==='route'&&obj?.open==='{'){
          const m=field(obj.body,'method'),path=field(obj.body,'url')??field(obj.body,'path')
          for(const v of m?.open==='['?m.body:[m])route(v,path)
        }else if(methods.has(a.toUpperCase()))route('"'+a+'"',obj)
      }
      if((t==='type'||t==='interface')&&identifier(a)&&/Props$/.test(a)){
        const group=body.slice(i+2,i+12).find(x=>x.open==='{')
        if(group)properties(group.body).forEach(v=>props.add(v))
      }
      if(a?.open==='('&&identifier(t)&&/^[A-Z]/.test(t)){
        const args=a.body
        if(args[0]?.open==='{'&&args[2]?.open!=='{'){
          args[0].body.forEach((x,n)=>{if((!n||args[0].body[n-1]===',')&&identifier(x))props.add(x)})
        }
        if(args[1]===':'&&args[2]?.open==='{')properties(args[2].body).forEach(v=>props.add(v))
      }
      if(t==='='&&a?.open==='('&&b==='='&&c==='>'&&a.body[2]?.open==='{'){
        properties(a.body[2].body).forEach(v=>props.add(v))
      }
    }
  }
  return {routes:[...routes],imports:[...imports],props:[...props],exports:[...exports],names:[...names]}
}
